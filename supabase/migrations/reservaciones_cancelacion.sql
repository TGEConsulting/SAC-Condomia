-- Cancelación de reservaciones: la cancela solo el administrador; el residente la solicita.
-- Además expone las fechas reservadas (sin quién reservó) para los calendarios.

alter table public.reservaciones
  add column if not exists cancelacion_solicitada_en timestamptz,
  add column if not exists cancelacion_motivo text check (char_length(cancelacion_motivo) <= 300);

-- Un residente solo puede crear solicitudes (no insertar reservaciones ya aprobadas).
alter policy reservaciones_ins on public.reservaciones with check (
  residente_id = (select auth.uid())
  and (select private.es_miembro(condominio_id))
  and estado = 'solicitada'
  and cancelacion_solicitada_en is null
);

create or replace function public.solicitar_cancelacion_reservacion(p_id uuid, p_motivo text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare r public.reservaciones;
begin
  update public.reservaciones v
     set cancelacion_solicitada_en = now(),
         cancelacion_motivo = nullif(left(btrim(coalesce(p_motivo, '')), 300), '')
   where v.id = p_id
     and v.residente_id = (select auth.uid())
     and private.es_miembro(v.condominio_id)
     and v.estado in ('solicitada', 'aprobada')
     and v.fecha >= (now() at time zone 'America/Mexico_City')::date
     and v.cancelacion_solicitada_en is null
  returning v.* into r;
  if not found then
    raise exception 'No se puede solicitar la cancelación de esta reservación.' using errcode = 'P0001';
  end if;
  perform private.avisar_roles(r.condominio_id, array['administrador'], 'Solicitud de cancelación de reservación',
    r.area || ' · ' || r.fecha::text || ' · unidad ' || coalesce(r.unidad, '?'), '/admin/reservaciones');
end $$;

revoke all on function public.solicitar_cancelacion_reservacion(uuid, text) from public, anon;
grant execute on function public.solicitar_cancelacion_reservacion(uuid, text) to authenticated;

-- Fechas ocupadas del condominio, sin residente ni unidad.
create or replace function public.fechas_reservadas(p_condominio uuid, p_desde date, p_hasta date)
returns table (area text, fecha date, horario text, estado text)
language sql stable security definer set search_path to '' as $$
  select r.area, r.fecha,
         -- el horario es texto libre: solo se muestra si parece un horario
         case when r.horario ~* '^[0-9 :.,hrsapmde–—-]{1,30}$' then r.horario end,
         r.estado
    from public.reservaciones r
   where r.condominio_id = p_condominio
     and r.fecha between p_desde and p_hasta
     and r.estado in ('solicitada', 'aprobada')
     and (private.es_miembro(p_condominio) or private.es_superadmin())
   order by r.fecha, r.area
$$;

revoke all on function public.fechas_reservadas(uuid, date, date) from public, anon;
grant execute on function public.fechas_reservadas(uuid, date, date) to authenticated;

-- Avisos: se agrega el caso «la administración mantiene la reservación».
create or replace function private.reservaciones_avisar()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'INSERT' and new.estado = 'solicitada' then
    perform private.avisar_roles(new.condominio_id, array['administrador'], 'Nueva solicitud de reservación', new.area || ' · ' || new.fecha::text || ' · unidad ' || coalesce(new.unidad, '?'), '/admin/reservaciones');
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado and new.estado in ('aprobada', 'rechazada', 'cancelada') and new.residente_id is not null and new.residente_id is distinct from (select auth.uid()) then
    perform private.notificar_usuario(new.residente_id, new.condominio_id, 'Tu reservación fue ' || new.estado, new.area || ' · ' || new.fecha::text, '/residente/comunidad');
  elsif tg_op = 'UPDATE' and old.estado = new.estado and old.cancelacion_solicitada_en is not null and new.cancelacion_solicitada_en is null and new.residente_id is distinct from (select auth.uid()) then
    perform private.notificar_usuario(new.residente_id, new.condominio_id, 'Tu reservación se mantiene', 'No se aceptó la cancelación: ' || new.area || ' · ' || new.fecha::text, '/residente/comunidad');
  end if;
  return null;
exception when others then return null;
end $$;
