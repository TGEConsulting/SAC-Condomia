-- Avisos de apartado: al apartar, el residente sabe que debe depositar la cuota 5 días antes
-- para que quede formalmente reservado; 7 días antes del evento recibe un recordatorio.
-- El push al teléfono lo entrega el disparador existente de public.notificaciones.

alter table public.reservaciones add column if not exists recordatorio_enviado_en timestamptz;

create or replace function private.reservaciones_avisar()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'INSERT' and new.estado = 'solicitada' then
    perform private.avisar_roles(new.condominio_id, array['administrador'], 'Nueva solicitud de reservación', new.area || ' · ' || new.fecha::text || ' · unidad ' || coalesce(new.unidad, '?'), '/admin/reservaciones');
    perform private.notificar_usuario(new.residente_id, new.condominio_id, 'Tu fecha quedó apartada',
      new.area || ' · ' || to_char(new.fecha, 'DD/MM/YYYY') || '. Para que quede formalmente reservada, deposita la cuota correspondiente '
      || case when new.fecha - 5 >= private.hoy_mx() then 'a más tardar el ' || to_char(new.fecha - 5, 'DD/MM/YYYY') || ' (5 días antes del evento).'
              else 'de inmediato: el plazo es de 5 días antes del evento.' end,
      '/residente/comunidad');
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado and new.estado in ('aprobada', 'rechazada', 'cancelada') and new.residente_id is not null and new.residente_id is distinct from (select auth.uid()) then
    perform private.notificar_usuario(new.residente_id, new.condominio_id, 'Tu reservación fue ' || new.estado, new.area || ' · ' || new.fecha::text, '/residente/comunidad');
  elsif tg_op = 'UPDATE' and old.estado = new.estado and old.cancelacion_solicitada_en is not null and new.cancelacion_solicitada_en is null and new.residente_id is distinct from (select auth.uid()) then
    perform private.notificar_usuario(new.residente_id, new.condominio_id, 'Tu reservación se mantiene', 'No se aceptó la cancelación: ' || new.area || ' · ' || new.fecha::text, '/residente/comunidad');
  end if;
  return null;
exception when others then return null;
end $$;

-- Recordatorio a quien sigue con la fecha solo apartada, 7 días antes (6 como respaldo si falló un día).
create or replace function private.recordar_apartados()
returns integer language sql security definer set search_path to '' as $$
  with pendientes as (
    update public.reservaciones r
       set recordatorio_enviado_en = now()
     where r.estado = 'solicitada'
       and r.cancelacion_solicitada_en is null
       and r.recordatorio_enviado_en is null
       and r.fecha - private.hoy_mx() between 6 and 7
       and r.creado_en < now() - interval '12 hours'
    returning r.residente_id, r.condominio_id, r.area, r.fecha
  ), avisos as (
    insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
    select p.residente_id, p.condominio_id, 'Recordatorio: falta tu depósito',
           'Faltan ' || (p.fecha - private.hoy_mx()) || ' días para tu evento (' || p.area || ' · ' || to_char(p.fecha, 'DD/MM/YYYY')
           || '). Deposita la cuota correspondiente a más tardar el ' || to_char(p.fecha - 5, 'DD/MM/YYYY') || ' para que quede formalmente reservado.',
           '/residente/comunidad'
      from pendientes p
    returning 1
  )
  select count(*)::int from avisos
$$;

revoke all on function private.recordar_apartados() from public, anon, authenticated;

-- 15:00 UTC = 9:00 en el centro de México.
select cron.schedule('recordatorio-apartados', '0 15 * * *', 'select private.recordar_apartados()');
