-- Al residente se le pregunta si su visita sigue dentro y si recibió su entrega. Tiene 3 días, contados desde el registro
-- (o desde la fecha programada de la entrega), y si nadie de la casa contesta se cierra con un comentario, sin avisar.
-- Aditivo: columnas nuevas, funciones nuevas y dos tareas diarias. No cierra nada al aplicarse.
-- Lo que se registró antes de esta migración también se pregunta primero: nadie tiene menos de 3 días para contestar.
-- Para deshacer: select cron.unschedule('preguntar-a-residentes'); select cron.unschedule('cerrar-sin-confirmar');
-- las columnas y funciones pueden quedarse.
-- Aplicar antes de publicar el código: las pantallas leen las columnas nuevas.

alter table public.visitas
  add column if not exists cierre_comentario text,
  add column if not exists preguntado_en timestamptz,
  add column if not exists sigue_dentro_en timestamptz;
alter table public.paquetes
  add column if not exists cierre_comentario text,
  add column if not exists preguntado_en timestamptz,
  add column if not exists sin_recibir_en timestamptz;
comment on column public.visitas.cierre_comentario is 'Por qué se cerró sin que una persona lo registrara.';
comment on column public.visitas.preguntado_en is 'Cuándo se le preguntó a la casa si la visita sigue dentro; vuelve a nulo cuando contesta que sí.';
comment on column public.visitas.sigue_dentro_en is 'Última vez que la casa contestó que la visita sigue dentro.';
comment on column public.paquetes.cierre_comentario is 'Por qué se cerró sin que una persona lo registrara.';
comment on column public.paquetes.preguntado_en is 'Cuándo se le preguntó a la casa si recibió la entrega.';
comment on column public.paquetes.sin_recibir_en is 'Última vez que la casa contestó que no la ha recibido.';

-- Un cierre automático nunca avisa, tampoco cuando la entrega queda como entregada.
create or replace function private.paquetes_avisar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' and new.estado = 'esperado' then
    perform private.avisar_roles(new.condominio_id, array['vigilante'], 'Paquete esperado', 'Unidad ' || coalesce(new.unidad, '?') || ': ' || coalesce(new.mensajeria, 'paquete'), '/vigilante/paquetes-esperados');
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado and not new.cierre_automatico then
    if new.estado = 'entregado' then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Paquete entregado', coalesce(new.mensajeria, 'Tu paquete') || ' fue entregado.', '/residente/visitas');
    elsif new.estado = 'no_recibido' then
      perform private.avisar_unidad(new.condominio_id, new.unidad, 'Paquete no recibido', coalesce(new.mensajeria, 'Tu paquete') || ' no pudo recibirse en caseta.', '/residente/visitas');
    end if;
  end if;
  return null;
exception when others then return null;
end $function$;

-- Al llegar una entrega esperada la pregunta empieza de nuevo: lo contestado antes era sobre si ya había llegado.
create or replace function private.paquetes_reinicia_pregunta() returns trigger
 language plpgsql set search_path to ''
as $$
begin
  new.preguntado_en := null;
  new.sin_recibir_en := null;
  return new;
end $$;
drop trigger if exists paquetes_reinicia_pregunta on public.paquetes;
create trigger paquetes_reinicia_pregunta before update of estado on public.paquetes
  for each row when (old.estado = 'esperado' and new.estado = 'recibido') execute function private.paquetes_reinicia_pregunta();

-- Tras contestar «Sigue aquí», ninguna persona de la casa vuelve a ver la pregunta en 2 horas.
create or replace function public.visitas_por_confirmar_salida(p_condominio uuid)
 returns table (id uuid, visitante text, unidad text, ingreso_en timestamptz)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select v.id, v.visitante, v.unidad, v.ingreso_en
  from public.visitas v
  where v.condominio_id = p_condominio
    and v.estado = 'ingreso'
    and v.salida_en is null
    and v.ingreso_en < now() - interval '5 hours'
    and v.ingreso_en >= now() - interval '14 days'
    and (v.sigue_dentro_en is null or v.sigue_dentro_en < now() - interval '2 hours')
    and exists (
      select 1 from public.inscripciones i
      where i.user_id = (select auth.uid()) and i.condominio_id = v.condominio_id
        and i.rol = 'residente' and i.estado = 'activo' and i.unidad = v.unidad
    )
  order by v.ingreso_en
  limit 5
$function$;

-- Día desde el que cuentan los 3 días.
create or replace function private.dia_visita(v public.visitas) returns date
 language sql stable set search_path to ''
as $$ select (greatest(v.ingreso_en, v.sigue_dentro_en) at time zone 'America/Mexico_City')::date $$;

create or replace function private.dia_entrega(p public.paquetes) returns date
 language sql stable set search_path to ''
as $$
  select case when p.estado = 'esperado' then greatest(coalesce(p.fecha_estimada, (p.creado_en at time zone 'America/Mexico_City')::date), (p.sin_recibir_en at time zone 'America/Mexico_City')::date)
    else (coalesce(p.llegada_en, p.creado_en) at time zone 'America/Mexico_City')::date end
$$;

-- Último día para contestar: 3 días después de `p_dia`; si se preguntó más tarde de lo normal, 3 días contando el de la pregunta.
create or replace function private.limite_respuesta(p_dia date, p_pregunta date) returns date
 language sql immutable set search_path to ''
as $$ select greatest(p_dia + 3, p_pregunta + 2) $$;

-- La pregunta sale una vez por registro, al día siguiente. Cada casa recibe a lo más un aviso de visitas y uno de entregas al día.
create or replace function private.preguntar_a_residentes()
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare hoy date := private.hoy_mx(); g record; n int := 0;
begin
  for g in
    with nuevas as (
      update public.visitas v set preguntado_en = now()
      from public.condominios c
      where c.id = v.condominio_id and c.estatus = 'activo'
        and v.estado = 'ingreso' and v.salida_en is null and v.preguntado_en is null
        and private.dia_visita(v) <= hoy - (case when v.sigue_dentro_en is null then 1 else 3 end)
      returning v.condominio_id, v.unidad, v.visitante, (v.ingreso_en at time zone 'America/Mexico_City')::date as dia, private.dia_visita(v) as base
    )
    select condominio_id, unidad, count(*)::int as cuantas, min(visitante) as visitante, min(dia) as dia, min(private.limite_respuesta(base, hoy)) as limite
    from nuevas where unidad is not null group by 1, 2
  loop
    perform private.avisar_unidad(g.condominio_id, g.unidad, '¿Tu visita sigue dentro?',
      case when g.cuantas = 1 then g.visitante || ' entró el ' || to_char(g.dia, 'DD/MM') || ' y no se registró su salida. '
        else 'Hay ' || g.cuantas || ' visitas a tu casa sin salida registrada. ' end
      || 'Contesta a más tardar el ' || to_char(g.limite, 'DD/MM') || '; después se cierra sin confirmar.', '/residente/visitas#por-confirmar');
    n := n + 1;
  end loop;

  for g in
    with nuevas as (
      update public.paquetes p set preguntado_en = now()
      from public.condominios c
      where c.id = p.condominio_id and c.estatus = 'activo' and p.preguntado_en is null
        and (p.estado = 'esperado' or (p.estado = 'recibido' and p.sin_recibir_en is null))
        and private.dia_entrega(p) <= hoy - (case when p.sin_recibir_en is null then 1 else 3 end)
      returning p.condominio_id, p.unidad, p.mensajeria, private.dia_entrega(p) as base
    )
    select condominio_id, unidad, count(*)::int as cuantas, min(mensajeria) as mensajeria, min(base) as dia, min(private.limite_respuesta(base, hoy)) as limite
    from nuevas where unidad is not null group by 1, 2
  loop
    perform private.avisar_unidad(g.condominio_id, g.unidad, case when g.cuantas = 1 then '¿Recibiste tu entrega?' else '¿Recibiste tus entregas?' end,
      case when g.cuantas = 1 then coalesce(g.mensajeria, 'Entrega') || ', del ' || to_char(g.dia, 'DD/MM') || '. '
        else 'Tienes ' || g.cuantas || ' entregas sin confirmar. ' end
      || 'Contesta a más tardar el ' || to_char(g.limite, 'DD/MM') || '; después se cierra sin confirmar.', '/residente/visitas#por-confirmar');
    n := n + 1;
  end loop;
  return n;
end $function$;

-- Cierra lo que ya pasó su último día sin respuesta. No borra nada y no avisa.
-- `p_antes_de` cierra además, sin haberlo preguntado, lo de días anteriores a esa fecha (para una limpieza única que pida la administración).
create or replace function private.cerrar_sin_confirmar(p_condominio uuid default null, p_antes_de date default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare hoy date := private.hoy_mx(); c_texto constant text := 'Se cierra sin confirmar por residente'; v_dentro int; v_pases int; v_recibidas int; v_esperadas int;
begin
  update public.visitas v set salida_en = now(), salida_automatica = true, cierre_comentario = c_texto
  where v.estado = 'ingreso' and v.salida_en is null and (p_condominio is null or v.condominio_id = p_condominio)
    and (private.dia_visita(v) < p_antes_de
      or (p_antes_de is null and v.preguntado_en is not null and private.limite_respuesta(private.dia_visita(v), (v.preguntado_en at time zone 'America/Mexico_City')::date) < hoy));
  get diagnostics v_dentro = row_count;

  -- Pases que nadie usó: a los 3 días de su última fecha. No hay nada que preguntar, porque la visita nunca entró.
  update public.visitas v set estado = 'vencida', cierre_comentario = c_texto
  where v.estado = 'pendiente' and (p_condominio is null or v.condominio_id = p_condominio)
    and coalesce(v.fecha_hasta, v.fecha) < coalesce(p_antes_de, hoy - 3);
  get diagnostics v_pases = row_count;

  -- La que el residente dijo no haber recibido se queda abierta hasta que alguien la aclare.
  update public.paquetes p set estado = 'entregado', cierre_automatico = true, cierre_comentario = c_texto
  where p.estado = 'recibido' and p.sin_recibir_en is null and (p_condominio is null or p.condominio_id = p_condominio)
    and (private.dia_entrega(p) < p_antes_de
      or (p_antes_de is null and p.preguntado_en is not null and private.limite_respuesta(private.dia_entrega(p), (p.preguntado_en at time zone 'America/Mexico_City')::date) < hoy));
  get diagnostics v_recibidas = row_count;

  update public.paquetes p set estado = 'no_recibido', cierre_automatico = true, cierre_comentario = c_texto
  where p.estado = 'esperado' and (p_condominio is null or p.condominio_id = p_condominio)
    and (private.dia_entrega(p) < p_antes_de
      or (p_antes_de is null and p.preguntado_en is not null and private.limite_respuesta(private.dia_entrega(p), (p.preguntado_en at time zone 'America/Mexico_City')::date) < hoy));
  get diagnostics v_esperadas = row_count;
  return jsonb_build_object('visitas_dentro', v_dentro, 'pases', v_pases, 'recibidas', v_recibidas, 'esperadas', v_esperadas);
end $function$;

-- Lo que contesta la casa.
create or replace function public.residente_visita_sigue(p_visita uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v public.visitas;
begin
  select * into v from public.visitas where id = p_visita for update;
  if not found then raise exception 'Visita no encontrada'; end if;
  if v.unidad is null or not (select private.es_residente_de_unidad(v.condominio_id, v.unidad)) then raise exception 'Sin permiso'; end if;
  if v.estado <> 'ingreso' or v.salida_en is not null then return; end if;
  update public.visitas set sigue_dentro_en = now(), preguntado_en = null where id = p_visita;
end $function$;

create or replace function public.residente_responde_entrega(p_paquete uuid, p_recibida boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare p public.paquetes;
begin
  if p_recibida is null then raise exception 'Falta la respuesta'; end if;
  select * into p from public.paquetes where id = p_paquete for update;
  if not found then raise exception 'Entrega no encontrada'; end if;
  if p.unidad is null or not (select private.es_residente_de_unidad(p.condominio_id, p.unidad)) then raise exception 'Sin permiso'; end if;
  if p.estado not in ('esperado', 'recibido') then return; end if; -- ya la contestó otra persona de la casa o ya se cerró
  if p_recibida then
    update public.paquetes set estado = 'entregado' where id = p.id;
    return;
  end if;
  update public.paquetes set sin_recibir_en = now(), preguntado_en = null where id = p.id;
  if p.estado = 'recibido' and p.sin_recibir_en is null then
    perform private.avisar_roles(p.condominio_id, array['administrador'], 'Entrega sin recibir',
      'Unidad ' || p.unidad || ': ' || coalesce(p.mensajeria, 'entrega') || ', del ' || to_char(private.dia_entrega(p), 'DD/MM') || '. El residente dice que no la tiene.', '/admin/paqueteria');
  end if;
end $function$;

revoke all on function private.dia_visita(public.visitas) from public, anon, authenticated;
revoke all on function private.dia_entrega(public.paquetes) from public, anon, authenticated;
revoke all on function private.limite_respuesta(date, date) from public, anon, authenticated;
revoke all on function private.paquetes_reinicia_pregunta() from public, anon, authenticated;
revoke all on function private.preguntar_a_residentes() from public, anon, authenticated;
revoke all on function private.cerrar_sin_confirmar(uuid, date) from public, anon, authenticated;
revoke all on function public.residente_visita_sigue(uuid) from public, anon;
revoke all on function public.residente_responde_entrega(uuid, boolean) from public, anon;
grant execute on function public.residente_visita_sigue(uuid) to authenticated;
grant execute on function public.residente_responde_entrega(uuid, boolean) to authenticated;

-- 6:32 a. m. cierra lo vencido; 8:45 a. m. pregunta, para que el aviso al celular salga con las tareas de las 9:00 (hora de México).
select cron.schedule('cerrar-sin-confirmar', '32 12 * * *', 'select private.cerrar_sin_confirmar()');
select cron.schedule('preguntar-a-residentes', '45 14 * * *', 'select private.preguntar_a_residentes()');
-- El cierre de entregas esperadas a los 14 días sobra, y cerraría algunas antes de preguntar. Para volver a él:
-- select cron.schedule('cerrar-paquetes-olvidados', '35 12 * * *', 'select private.cerrar_paquetes_olvidados()');
select cron.unschedule(jobid) from cron.job where jobname = 'cerrar-paquetes-olvidados';
