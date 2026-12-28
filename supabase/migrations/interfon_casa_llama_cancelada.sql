-- Interfón: la casa también puede llamar a la caseta cuando la caseta canceló la llamada.
-- Antes solo podía si nadie contestó o si la casa dijo que no. Lo demás queda igual: 30 minutos, tres intentos por visita, voz encendida,
-- casas bloqueadas, y se autoriza solo mientras dura la llamada que contestó la caseta.
--
-- Aplicar DESPUÉS de interfon_casa_llama.sql y ANTES de publicar el código. Reemplaza dos funciones con los mismos argumentos: conservan
-- sus permisos. A cada una se le quita un renglón, el que rechazaba las llamadas canceladas. No toca tablas ni datos, y el código anterior sigue
-- funcionando igual, porque no ofrece el botón en una llamada cancelada.
--
-- Para deshacer: volver a correr esas dos funciones como están en interfon_casa_llama.sql, con «create or replace».

create or replace function public.interfon_llamar_caseta(p_llamada uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas; nueva uuid;
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  if not found or not private.interfon_ve_casa(l.condominio_id, l.unidad, l.creado_en) then raise exception 'Sin permiso'; end if;
  if not private.interfon_voz_activa(l.condominio_id) then raise exception 'Hablar con la caseta no está activo en este condominio. Escríbele un mensaje.' using errcode = 'P0001'; end if;
  if l.estado = 'autorizada' then raise exception 'Tu casa ya autorizó esta entrada.' using errcode = 'P0001'; end if;
  if l.regla_usada_en is not null then raise exception 'Ya entró por la regla de tu casa. Si necesitas algo, escribe a la caseta.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.interfon_llamadas o where o.condominio_id = l.condominio_id and o.unidad = l.unidad and o.estado = 'llamando' and o.expira_en > now()) then
    raise exception 'La caseta te está llamando en este momento: contesta su llamada.' using errcode = 'P0001';
  end if;
  if l.expira_en + private.interfon_ventana_casa() <= now() then
    raise exception 'Ya pasaron 30 minutos desde que te llamó la caseta. Escríbele un mensaje.' using errcode = 'P0001';
  end if;
  if private.interfon_casa_bloqueada(l.condominio_id, l.unidad) then
    raise exception 'Tu casa está en «Unidades bloqueadas»: no hay llamadas con la caseta hasta regularizar el adeudo.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.interfon_devoluciones d where d.llamada_id = l.id) >= 3 then
    raise exception 'Tu casa ya llamó 3 veces por esta visita. Escribe a la caseta.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.inscripciones i where i.condominio_id = l.condominio_id and i.rol = 'vigilante' and i.estado = 'activo') then
    raise exception 'La caseta no tiene una cuenta activa para contestarte.' using errcode = 'P0001';
  end if;

  perform private.interfon_vencer(l.condominio_id, l.unidad); -- si nadie había cerrado la llamada de la caseta, queda «sin respuesta»
  perform private.interfon_devolucion_vencer(l.condominio_id, l.unidad);
  begin
    insert into public.interfon_devoluciones (llamada_id, condominio_id, unidad, creada_por, expira_en)
    values (l.id, l.condominio_id, l.unidad, (select auth.uid()), now() + private.interfon_espera())
    returning id into nueva;
  exception when unique_violation then
    raise exception 'Tu casa ya está llamando a la caseta.' using errcode = 'P0001';
  end;
  perform private.avisar_roles(l.condominio_id, array['vigilante'], 'La casa ' || l.unidad || ' te llama',
    l.visitante || ' (' || l.motivo || '). Toca para contestar.', '/vigilante/interfon/llamada/' || l.id || '?casa=' || nueva);
  return nueva;
end $$;

create or replace function public.interfon_devolucion_responder(p_devolucion uuid, p_autoriza boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare d public.interfon_devoluciones; l public.interfon_llamadas; yo uuid := (select auth.uid()); v_no_por uuid;
begin
  select * into d from public.interfon_devoluciones where id = p_devolucion;
  if not found or not (select private.es_residente_de_unidad(d.condominio_id, d.unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(d.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_autoriza is null then raise exception 'Falta la respuesta.' using errcode = 'P0001'; end if;
  -- Primero la llamada, igual que al llamar: dos personas de la casa a la vez quedan en orden.
  select * into l from public.interfon_llamadas where id = d.llamada_id for update;
  select * into d from public.interfon_devoluciones where id = p_devolucion for update;
  if l.estado = 'autorizada' then return jsonb_build_object('resultado', 'ya_respondida', 'estado', l.estado); end if;
  if l.regla_usada_en is not null or d.contestada_en is null or d.expira_en <= now() then
    return jsonb_build_object('resultado', 'tarde', 'estado', case when l.estado = 'llamando' then 'sin_respuesta' else l.estado end);
  end if;

  update public.interfon_devoluciones set respuesta = case when p_autoriza then 'autorizada' else 'no_autorizada' end where id = d.id;
  if l.estado = 'no_autorizada' and not p_autoriza then return jsonb_build_object('resultado', 'ok', 'estado', l.estado); end if; -- se queda en no
  v_no_por := case when l.estado = 'no_autorizada' then l.respondida_por end;
  update public.interfon_llamadas
  set no_antes_en = case when l.estado = 'no_autorizada' then l.respondida_en end, no_antes_por = v_no_por,
      estado = case when p_autoriza then 'autorizada' else 'no_autorizada' end, respondida_por = yo, respondida_en = now()
  where id = l.id;
  perform private.interfon_actualizar_avisos(l.id, case when p_autoriza then 'Entrada autorizada' else 'Entrada no autorizada' end, true);
  -- Al vigilante que contestó, por si ya cerró la llamada.
  if d.contestada_por is not null and d.contestada_por <> yo then
    perform private.notificar_usuario(d.contestada_por, l.condominio_id,
      'Casa ' || l.unidad || case when p_autoriza then ': autorizado' else ': NO autorizado' end,
      l.visitante || ' (' || l.motivo || ')' || case when l.estado = 'no_autorizada' then '. Antes había dicho que no.' else '' end, '/vigilante/interfon/llamada/' || l.id);
  end if;
  -- A quien había dicho que no, si sigue en la casa y es otra persona: su respuesta ya no es la que vale.
  if v_no_por is not null and v_no_por <> yo and v_no_por in (select private.residentes_de_unidad(l.condominio_id, l.unidad)) then
    perform private.notificar_usuario(v_no_por, l.condominio_id, 'Tu casa cambió la respuesta a la caseta',
      l.visitante || ' (' || l.motivo || '): ahora está autorizado.', '/residente/interfon/' || l.id);
  end if;
  return jsonb_build_object('resultado', 'ok', 'estado', case when p_autoriza then 'autorizada' else 'no_autorizada' end);
end $$;
