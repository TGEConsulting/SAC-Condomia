-- Aditivo: no cambia nada de lo que hoy funciona.
-- 1) QR de acceso del proveedor, asignado por el administrador a un usuario con rol proveedor.
alter table public.proveedores_autorizados
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists codigo_qr text;
create unique index if not exists proveedores_autorizados_codigo_qr_key on public.proveedores_autorizados (codigo_qr) where codigo_qr is not null;
create unique index if not exists proveedores_autorizados_usuario_key on public.proveedores_autorizados (condominio_id, user_id) where user_id is not null;

-- 2) Cada entrada de proveedor recuerda a qué proveedor autorizado corresponde, para poder registrar su salida con el mismo QR.
alter table public.visitas
  add column if not exists proveedor_autorizado_id uuid references public.proveedores_autorizados(id) on delete set null;
create index if not exists visitas_proveedor_autorizado_idx on public.visitas (proveedor_autorizado_id) where proveedor_autorizado_id is not null;

create or replace function public.registrar_entrada_proveedor(p_proveedor uuid, p_unidad text, p_excepcion boolean default false, p_foto_placa text default null::text)
 returns text language plpgsql security definer set search_path to ''
as $$
declare p public.proveedores_autorizados; ahora timestamp := (now() at time zone 'America/Mexico_City'); dia int; fuera boolean; nota text;
begin
  select * into p from public.proveedores_autorizados where id = p_proveedor;
  if not found then raise exception 'Proveedor no encontrado'; end if;
  if not (select private.tiene_rol(p.condominio_id, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p.estado = 'pendiente' then raise exception 'Este proveedor está pendiente de aprobación del administrador. Registra la visita sin QR y confirma con el residente.'; end if;
  if p.estado = 'suspendido' then raise exception 'Este proveedor está suspendido. No se permite el acceso.'; end if;
  if coalesce(trim(p_unidad), '') = '' then raise exception 'Indica a qué unidad o área va.'; end if;
  if exists (select 1 from public.visitas v where v.proveedor_autorizado_id = p.id and v.estado = 'ingreso' and v.salida_en is null and v.ingreso_en >= now() - interval '14 days') then
    raise exception 'Este proveedor ya tiene una entrada sin salida. Registra primero su salida.';
  end if;
  dia := extract(dow from ahora)::int;
  fuera := not (dia = any (p.dias)) or ahora::time < p.hora_desde or ahora::time > p.hora_hasta
           or (cardinality(p.unidades) > 0 and not (trim(p_unidad) = any (p.unidades)));
  if fuera and not p_excepcion then raise exception 'Fuera del horario o de las unidades autorizadas. Si ya confirmaste el acceso, regístralo como excepción.'; end if;
  nota := case when fuera then 'Excepción: fuera de horario o unidad autorizada' else 'Proveedor autorizado' end;
  insert into public.visitas (condominio_id, registrada_por, unidad, visitante, tipo, fecha, horario, estado, ingreso_en, foto_placa, proveedor_autorizado_id)
  values (p.condominio_id, (select auth.uid()), trim(p_unidad), p.nombre || coalesce(' · ' || nullif(p.empresa, ''), ''), 'proveedor', private.hoy_mx(), nota, 'ingreso', now(),
          case when p_foto_placa like p.condominio_id::text || '/%' then p_foto_placa end, p.id);
  return nota;
end $$;

-- 3) El proveedor ve su propio pase (no puede leer el catálogo completo).
create or replace function public.mi_pase_proveedor(p_condominio uuid)
 returns table (codigo text, nombre text, empresa text, servicio text, dias int[], hora_desde time, hora_hasta time, unidades text[], estado text, dentro_desde timestamptz)
 language sql stable security definer set search_path to ''
as $$
  select p.codigo_qr, p.nombre, p.empresa, p.servicio, p.dias, p.hora_desde, p.hora_hasta, p.unidades, p.estado,
    (select max(v.ingreso_en) from public.visitas v where v.proveedor_autorizado_id = p.id and v.estado = 'ingreso' and v.salida_en is null and v.ingreso_en >= now() - interval '14 days')
  from public.proveedores_autorizados p
  where p.condominio_id = p_condominio and p.user_id = (select auth.uid()) and p.codigo_qr is not null
  limit 1
$$;
revoke all on function public.mi_pase_proveedor(uuid) from public, anon;
grant execute on function public.mi_pase_proveedor(uuid) to authenticated;

-- 4) Varias fotos de evidencia por orden.
alter table public.incidencias
  add column if not exists evidencia_fotos text[] not null default '{}';
