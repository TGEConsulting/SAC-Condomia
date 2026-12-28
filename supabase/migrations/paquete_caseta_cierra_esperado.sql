-- Entregas/Servicios: si la unidad tenía un paquete esperado, la llegada se registra sobre ese paquete
-- (primero el de la misma paquetería, si no el más antiguo) en lugar de crear uno nuevo.
create or replace function public.registrar_paquete_caseta(p_condominio uuid, p_unidades text[], p_mensajeria text, p_guia text, p_nota text, p_placa text DEFAULT NULL::text, p_foto_placa text DEFAULT NULL::text, p_foto_ine text DEFAULT NULL::text, p_repartidor text DEFAULT NULL::text, p_autorizada boolean DEFAULT NULL::boolean, p_modo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u text; v_lote uuid := gen_random_uuid(); r uuid; avisados int := 0; sin text[] := '{}'; n int; primero uuid; bloqueadas text[] := '{}'; b record;
  v_esperado uuid; v_mensajeria text := nullif(trim(p_mensajeria), ''); esperados text[] := '{}';
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p_unidades is null or cardinality(p_unidades) = 0 then raise exception 'Elige al menos una unidad.'; end if;
  if cardinality(p_unidades) > 20 then raise exception 'Máximo 20 unidades por paquete.'; end if;
  if p_modo is not null and p_modo not in ('puerta','vigilancia','llamar') then raise exception 'Modo de entrega inválido.'; end if;
  foreach u in array p_unidades loop
    if not exists (select 1 from public.unidades where condominio_id = p_condominio and numero = u and activa) then raise exception 'La unidad % no existe.', u; end if;
  end loop;
  -- La caseta no recibe paquetería de unidades bloqueadas (la administración sí puede registrarla)
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then
    foreach u in array p_unidades loop
      select * into b from private.bloqueo_unidad(p_condominio, u);
      if b.por_morosidad or b.por_fondo then bloqueadas := bloqueadas || u; end if;
    end loop;
    if cardinality(bloqueadas) > 0 then
      raise exception 'Paquetería bloqueada por adeudo en la unidad %. No se registró ningún paquete.', array_to_string(bloqueadas, ', ') using errcode = 'P0001';
    end if;
  end if;
  foreach u in array p_unidades loop
    select x into primero from private.residentes_de_unidad(p_condominio, u) x limit 1;
    v_esperado := null;
    select id into v_esperado from public.paquetes
      where condominio_id = p_condominio and unidad = u and estado = 'esperado'
      order by (v_mensajeria is not null and lower(trim(coalesce(mensajeria, ''))) = lower(v_mensajeria)) desc, creado_en
      limit 1 for update;
    if v_esperado is not null then
      update public.paquetes set estado = 'recibido', llegada_en = now(), registrado_por = (select auth.uid()), origen = 'caseta', lote = v_lote,
        mensajeria = coalesce(mensajeria, v_mensajeria), guia = coalesce(guia, nullif(trim(p_guia), '')),
        modo = coalesce(p_modo, modo), nota = coalesce(nullif(trim(p_nota), ''), nota),
        placa = nullif(trim(p_placa), ''), foto_placa = nullif(p_foto_placa, ''), foto_ine = nullif(p_foto_ine, ''), repartidor = nullif(trim(p_repartidor), ''),
        autorizada = p_autorizada, enterado_en = coalesce(enterado_en, now()), enterado_por = coalesce(enterado_por, (select auth.uid()))
      where id = v_esperado;
      esperados := esperados || u;
    else
      insert into public.paquetes (condominio_id, residente_id, unidad, mensajeria, guia, modo, estado, llegada_en, registrado_por, origen, lote, nota, placa, foto_placa, foto_ine, repartidor, autorizada)
      values (p_condominio, primero, u, v_mensajeria, nullif(trim(p_guia), ''), coalesce(p_modo, 'vigilancia'), 'recibido', now(), (select auth.uid()), 'caseta', v_lote, nullif(trim(p_nota), ''), nullif(trim(p_placa), ''), nullif(p_foto_placa, ''), nullif(p_foto_ine, ''), nullif(trim(p_repartidor), ''), p_autorizada);
    end if;
    n := 0;
    for r in select * from private.residentes_de_unidad(p_condominio, u) loop
      perform private.notificar_usuario(r, p_condominio, 'Llegó una entrega para tu unidad',
        'Unidad ' || u || ': ' || coalesce(v_mensajeria, 'entrega') || ' en vigilancia' || case when nullif(trim(p_nota), '') is not null then ' · ' || trim(p_nota) else '' end, '/residente/visitas');
      n := n + 1;
    end loop;
    avisados := avisados + n;
    if n = 0 then sin := sin || u; end if;
  end loop;
  return jsonb_build_object('unidades', cardinality(p_unidades), 'avisados', avisados, 'sin_residente', to_jsonb(sin), 'esperados', to_jsonb(esperados));
end $function$;
