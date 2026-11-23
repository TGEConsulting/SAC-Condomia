-- Integración Hikvision: tags RFID, bitácora de accesos y suspensión automática por morosidad.
-- NOTA: en Condomia no existe `public.residentes.es_moroso`; la morosidad se calcula con
-- private.bloqueo_unidad(), así que el trigger vive sobre `public.cuotas`.

create table if not exists public.tags_acceso (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  user_id uuid references public.perfiles(id) on delete set null,
  nombre_residente text not null,
  card_no text not null,
  -- Peatonal (puerta de personas) o vehicular (pluma/portón). Una unidad puede tener varios de cada tipo.
  tipo text not null default 'peatonal' check (tipo in ('peatonal', 'vehicular')),
  -- Identificador del usuario en el controlador (máx. 32 caracteres): el uuid sin guiones.
  employee_no text not null unique default replace(gen_random_uuid()::text, '-', ''),
  estado text not null default 'activo' check (estado in ('activo', 'suspendido', 'inactivo')),
  sincronizado_hikvision boolean not null default false,
  error_sincronizacion text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint tags_acceso_card_no_unico unique (card_no)
);
create index if not exists tags_acceso_condominio_idx on public.tags_acceso (condominio_id, unidad);

create table if not exists public.bitacora_accesos (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid references public.condominios(id) on delete set null,
  tag_id uuid references public.tags_acceso(id) on delete set null,
  card_no text,
  employee_no text,
  puerta text,
  permitido boolean not null,
  tipo_evento text,
  fecha_evento timestamptz not null default now(),
  crudo jsonb,
  creado_en timestamptz not null default now()
);
create index if not exists bitacora_accesos_fecha_idx on public.bitacora_accesos (fecha_evento desc);
create index if not exists bitacora_accesos_card_idx on public.bitacora_accesos (card_no);

-- RLS: la administración gestiona los tags; comité y vigilancia solo consultan.
alter table public.tags_acceso enable row level security;
alter table public.bitacora_accesos enable row level security;

drop policy if exists tags_acceso_leer on public.tags_acceso;
create policy tags_acceso_leer on public.tags_acceso for select
  using (private.tiene_rol(condominio_id, array['administrador','comite','vigilante']::public.rol_tge[]) or private.es_superadmin());
drop policy if exists tags_acceso_admin on public.tags_acceso;
create policy tags_acceso_admin on public.tags_acceso for all
  using (private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]))
  with check (private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]));

drop policy if exists bitacora_accesos_leer on public.bitacora_accesos;
create policy bitacora_accesos_leer on public.bitacora_accesos for select
  using (private.tiene_rol(condominio_id, array['administrador','comite','vigilante']::public.rol_tge[]) or private.es_superadmin());
-- Las inserciones las hace el webhook con la llave de servicio (se salta el RLS).

-- Suspende/reactiva los tags de UNA unidad según su bloqueo (cuotas o fondo de reserva).
create or replace function public.fn_sincronizar_tags_unidad(p_condominio uuid, p_unidad text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_bloqueada boolean;
begin
  select (b.por_morosidad or b.por_fondo) into v_bloqueada
    from private.bloqueo_unidad(p_condominio, p_unidad) b;
  update public.tags_acceso
     set estado = case when coalesce(v_bloqueada, false) then 'suspendido' else 'activo' end,
         sincronizado_hikvision = false,
         actualizado_en = now()
   where condominio_id = p_condominio
     and unidad = p_unidad
     and estado <> 'inactivo'
     and estado is distinct from (case when coalesce(v_bloqueada, false) then 'suspendido' else 'activo' end);
end $$;

-- Trigger sobre cuotas: reevalúa la unidad afectada.
create or replace function public.fn_sincronizar_tags_por_morosidad()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.fn_sincronizar_tags_unidad(coalesce(new.condominio_id, old.condominio_id), coalesce(new.unidad, old.unidad));
  return null;
end $$;

drop trigger if exists trg_morosidad_tags_acceso on public.cuotas;
create trigger trg_morosidad_tags_acceso
  after insert or delete or update of estado, monto, recargo, monto_pagado, vence, recargo_condonado on public.cuotas
  for each row execute function public.fn_sincronizar_tags_por_morosidad();

-- Reevalúa todo un condominio (para un cron diario: la morosidad también cambia con el paso del tiempo).
create or replace function public.fn_sincronizar_tags_condominio(p_condominio uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  u text;
  n integer := 0;
begin
  for u in select distinct unidad from public.tags_acceso where condominio_id = p_condominio and estado <> 'inactivo' loop
    perform public.fn_sincronizar_tags_unidad(p_condominio, u);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.fn_sincronizar_tags_unidad(uuid, text) from public, anon, authenticated;
revoke all on function public.fn_sincronizar_tags_condominio(uuid) from public, anon, authenticated;

-- Bitácora enriquecida (respeta el RLS de quien consulta).
create or replace view public.vista_bitacora_accesos with (security_invoker = on) as
select
  b.id,
  b.condominio_id,
  t.unidad,
  t.tipo,
  coalesce(t.nombre_residente, p.nombre, un.propietario) as residente,
  b.card_no,
  b.puerta,
  b.permitido,
  b.tipo_evento,
  b.fecha_evento
from public.bitacora_accesos b
left join public.tags_acceso t on t.id = b.tag_id
left join public.perfiles p on p.id = t.user_id
left join public.unidades un on un.condominio_id = t.condominio_id and un.numero = t.unidad;
