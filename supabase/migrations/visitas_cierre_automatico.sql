-- Visitas que entraron y nunca se les registró salida: se cierran solas a los 14 días, sin avisar al residente.
alter table public.visitas add column if not exists salida_automatica boolean not null default false;

-- El aviso «Tu visita salió» solo se envía cuando la salida la registró una persona.
create or replace function private.visitas_avisar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.estado = 'pendiente' then
      perform private.avisar_roles(new.condominio_id, array['vigilante'], 'Visita esperada', 'Unidad ' || coalesce(new.unidad, '?') || ': ' || new.visitante || ' (' || new.fecha::text || ')', '/vigilante/visitas');
    elsif new.estado = 'ingreso' then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Visita en caseta', new.visitante || ' ingresó al condominio (registrada por vigilancia).', '/residente/visitas');
    end if;
  elsif tg_op = 'UPDATE' then
    if old.estado is distinct from new.estado and new.estado = 'ingreso' then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Tu visita llegó', new.visitante || ' ingresó al condominio.', '/residente/visitas');
    end if;
    if old.salida_en is null and new.salida_en is not null and not new.salida_automatica then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Tu visita salió', new.visitante || ' salió del condominio.', '/residente/visitas');
    end if;
  end if;
  return null;
exception when others then return null;
end $function$;

create or replace function private.cerrar_visitas_olvidadas(p_dias integer default 14)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare n int;
begin
  update public.visitas set salida_en = now(), salida_automatica = true
  where estado = 'ingreso' and salida_en is null and ingreso_en < now() - make_interval(days => p_dias);
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function private.cerrar_visitas_olvidadas(integer) from public, anon, authenticated;

-- Cierre único de las visitas antiguas: todas las que entraron antes de ayer y siguen sin salida.
update public.visitas set salida_en = now(), salida_automatica = true
where estado = 'ingreso' and salida_en is null
  and ingreso_en < ((date_trunc('day', now() at time zone 'America/Mexico_City') - interval '1 day') at time zone 'America/Mexico_City');

-- Todos los días a las 6:30 a. m. (hora de México) se cierran las que lleven más de 14 días dentro.
select cron.schedule('cerrar-visitas-olvidadas', '30 12 * * *', 'select private.cerrar_visitas_olvidadas()');

-- El vigilante ve las visitas que siguen dentro hasta por 14 días (antes: ayer y hoy), para poder responder si ya salieron.
alter policy visitas_sel on public.visitas using (
  residente_id = (select auth.uid())
  or (select private.es_superadmin())
  or (select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]))
  or (
    (select private.tiene_rol(condominio_id, array['vigilante']::public.rol_tge[]))
    and (
      estado = 'pendiente'
      or (estado = 'ingreso' and salida_en is null and ingreso_en >= now() - interval '14 days')
    )
  )
);
