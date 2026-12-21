-- Alta de prueba por cuenta propia (diciembre 2026).
-- Cualquier persona crea su cuenta en /prueba con correo y teléfono. Al confirmar el correo
-- (enlace que manda Supabase Auth), se crea su condominio de prueba y queda como administradora.
-- La prueba dura los días que fije el superadministrador (14 por defecto); al vencer, el condominio
-- se suspende (los datos se conservan) y el superadministrador lo reactiva si contrata.
-- Cada alta queda registrada en public.altas_prueba, que solo ve el superadministrador.

-- Si auth.users está ocupada, falla en 5 s en lugar de dejar en espera los inicios de sesión.
set lock_timeout = '5s';

-- 1) Ajustes de la prueba: una sola fila, editable desde Panel maestro › Pruebas.
create table if not exists public.prueba_config (
  id boolean primary key default true check (id),
  dias integer not null default 14 check (dias between 1 and 90),
  plan text not null default 'premium' check (plan in ('basico', 'esencial', 'pro', 'premium', 'empresarial')),
  -- Módulos del plan de prueba (los calcula la app con modulosDePlan al guardar).
  modulos jsonb not null default '{"visitas":true,"paqueteria":true,"incidencias":true,"rondas":true,"comunicados":true,"encuestas":true,"servicios":true,"reservaciones":true,"cobranza":true,"gastos":true,"finanzas":true,"estados_bancarios":true,"reportes":true,"directorio":true,"proveedores":true,"mantenimiento":true,"asambleas":true,"documentos":true,"mercado":false}'::jsonb,
  -- Apagada: /prueba muestra «solicita una demostración» y no se registran altas nuevas.
  abierta boolean not null default true,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references auth.users(id) on delete set null
);
insert into public.prueba_config (id) values (true) on conflict (id) do nothing;

alter table public.prueba_config enable row level security;
drop policy if exists prueba_config_sel on public.prueba_config;
-- La página pública lee los días y si la prueba está abierta.
create policy prueba_config_sel on public.prueba_config for select to anon, authenticated using (true);
drop policy if exists prueba_config_upd on public.prueba_config;
create policy prueba_config_upd on public.prueba_config for update to authenticated
  using ((select private.es_superadmin())) with check ((select private.es_superadmin()));

-- 2) Registro de altas de prueba.
create table if not exists public.altas_prueba (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  nombre text not null check (char_length(nombre) between 1 and 120),
  correo text not null check (char_length(correo) between 3 and 320),
  telefono text not null check (telefono ~ '^[0-9]{10,13}$'),
  condominio text not null check (char_length(condominio) between 2 and 120),
  unidades integer check (unidades between 1 and 10000),
  plan text not null,
  dias integer not null check (dias between 1 and 90),
  -- pendiente_correo: aún no confirma su correo · activa: prueba en curso · vencida: terminó y el condominio se suspendió
  -- convertida: el superadministrador la marcó como cliente (ya no se suspende al vencer)
  estado text not null default 'pendiente_correo' check (estado in ('pendiente_correo', 'activa', 'vencida', 'convertida')),
  condominio_id uuid references public.condominios(id) on delete set null,
  correo_verificado_en timestamptz,
  inicia_en timestamptz,
  vence_en timestamptz,
  -- Si algo falló al crear el condominio, aquí queda el motivo (el alta sigue pendiente).
  error text,
  creado_en timestamptz not null default now()
);
create index if not exists altas_prueba_estado_idx on public.altas_prueba (estado, vence_en);
create index if not exists altas_prueba_creado_idx on public.altas_prueba (creado_en desc);
create index if not exists altas_prueba_condominio_idx on public.altas_prueba (condominio_id);

alter table public.altas_prueba enable row level security;
drop policy if exists altas_prueba_sel on public.altas_prueba;
create policy altas_prueba_sel on public.altas_prueba for select to authenticated using ((select private.es_superadmin()));
drop policy if exists altas_prueba_upd on public.altas_prueba;
create policy altas_prueba_upd on public.altas_prueba for update to authenticated
  using ((select private.es_superadmin())) with check ((select private.es_superadmin()));
-- Sin política de inserción: las altas solo las crea el disparador de auth.users.

-- 3) Registrar el alta al crear la cuenta (metadato alta_prueba = 'si' que manda /prueba).
create or replace function private.alta_prueba_registrar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  cfg public.prueba_config;
begin
  if coalesce(m->>'alta_prueba', '') <> 'si' then return new; end if;
  select * into cfg from public.prueba_config where id;
  if not found or not cfg.abierta then return new; end if;
  insert into public.altas_prueba (user_id, nombre, correo, telefono, condominio, unidades, plan, dias)
  values (
    new.id,
    left(trim(coalesce(nullif(m->>'nombre', ''), new.email)), 120),
    new.email,
    regexp_replace(coalesce(m->>'telefono', ''), '[^0-9]', '', 'g'),
    left(trim(coalesce(m->>'condominio', '')), 120),
    case when coalesce(m->>'unidades', '') ~ '^[0-9]{1,5}$' and (m->>'unidades')::int between 1 and 10000 then (m->>'unidades')::int end,
    cfg.plan,
    cfg.dias
  );
  return new;
exception when others then
  -- Nunca impedir que se cree la cuenta.
  return new;
end $function$;
revoke all on function private.alta_prueba_registrar() from public, anon, authenticated;

drop trigger if exists alta_prueba_registrar on auth.users;
create trigger alta_prueba_registrar after insert on auth.users
  for each row execute function private.alta_prueba_registrar();

-- 4) Al confirmar el correo: crear el condominio de prueba e inscribir a la persona como administradora.
create or replace function private.alta_prueba_activar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  a public.altas_prueba;
  cfg public.prueba_config;
  cid uuid;
begin
  if old.email_confirmed_at is not null or new.email_confirmed_at is null then return new; end if;
  select * into a from public.altas_prueba where user_id = new.id and estado = 'pendiente_correo' for update;
  if not found then return new; end if;
  begin
    select * into cfg from public.prueba_config where id;
    insert into public.condominios (nombre, plan, unidades, modulos)
      values (a.condominio, cfg.plan, coalesce(a.unidades, 0), cfg.modulos)
      returning id into cid;
    insert into public.inscripciones (user_id, condominio_id, rol, estado)
      values (new.id, cid, 'administrador', 'activo');
    -- La duración es la que se le mostró al registrarse (a.dias).
    update public.altas_prueba
       set estado = 'activa', condominio_id = cid, plan = cfg.plan, correo_verificado_en = new.email_confirmed_at,
           inicia_en = now(), vence_en = now() + make_interval(days => a.dias), error = null
     where id = a.id;
  exception when others then
    update public.altas_prueba set error = left(sqlerrm, 500) where id = a.id;
  end;
  return new;
end $function$;
revoke all on function private.alta_prueba_activar() from public, anon, authenticated;

drop trigger if exists alta_prueba_activar on auth.users;
create trigger alta_prueba_activar after update of email_confirmed_at on auth.users
  for each row execute function private.alta_prueba_activar();

-- 5) Vencimiento: cada hora, las pruebas activas cuyo plazo terminó pasan a «vencida» y su condominio se suspende.
create or replace function private.vencer_altas_prueba()
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare n int;
begin
  with v as (
    update public.altas_prueba set estado = 'vencida'
     where estado = 'activa' and vence_en <= now()
    returning condominio_id
  )
  update public.condominios set estatus = 'suspendido'
   where id in (select condominio_id from v where condominio_id is not null) and estatus = 'activo';
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function private.vencer_altas_prueba() from public, anon, authenticated;

select cron.schedule('vencer-altas-prueba', '15 * * * *', 'select private.vencer_altas_prueba()');
