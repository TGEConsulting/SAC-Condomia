-- Paquetes esperados que nunca llegaron: se cierran solos 14 días después de la fecha estimada
-- (o de la fecha del aviso, si no se indicó fecha estimada), sin avisar al residente.
alter table public.paquetes add column if not exists cierre_automatico boolean not null default false;

-- Los avisos «Paquete no recibido» solo se envían cuando lo marcó una persona.
create or replace function private.paquetes_avisar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' and new.estado = 'esperado' then
    perform private.avisar_roles(new.condominio_id, array['vigilante'], 'Paquete esperado', 'Unidad ' || coalesce(new.unidad, '?') || ': ' || coalesce(new.mensajeria, 'paquete'), '/vigilante/paquetes-esperados');
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado then
    if new.estado = 'entregado' then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Paquete entregado', coalesce(new.mensajeria, 'Tu paquete') || ' fue entregado.', '/residente/visitas');
    elsif new.estado = 'no_recibido' and not new.cierre_automatico then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Paquete no recibido', coalesce(new.mensajeria, 'Tu paquete') || ' no pudo recibirse en caseta.', '/residente/visitas');
    end if;
  end if;
  return null;
exception when others then return null;
end $function$;

create or replace function private.cerrar_paquetes_olvidados(p_dias integer default 14)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare n int;
begin
  update public.paquetes set estado = 'no_recibido', cierre_automatico = true
  where estado = 'esperado'
    and coalesce(fecha_estimada, (creado_en at time zone 'America/Mexico_City')::date) < private.hoy_mx() - p_dias;
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function private.cerrar_paquetes_olvidados(integer) from public, anon, authenticated;

-- Cierre de los que ya están vencidos hoy y, en adelante, todos los días a las 6:35 a. m. (hora de México).
select private.cerrar_paquetes_olvidados();
select cron.schedule('cerrar-paquetes-olvidados', '35 12 * * *', 'select private.cerrar_paquetes_olvidados()');
