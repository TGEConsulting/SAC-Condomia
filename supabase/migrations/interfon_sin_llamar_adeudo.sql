-- Interfón de caseta: a las casas bloqueadas por adeudo no se les llama.
-- Son exactamente las de «Unidades bloqueadas» (private.bloqueo_unidad), en todos los condominios con el interfón encendido. Una casa que
-- debe y no está en esa lista recibe llamadas como siempre. Se calcula al momento: al quedar pagado el adeudo, o con el primer pago de un
-- convenio autorizado (convenios_pago.sql), vuelve a recibir llamadas sin hacer nada más; si no cumple el convenio, se vuelve a bloquear.
-- Tampoco vale para ellas ninguna regla de «si nadie contesta», incluida «Que decida el vigilante».
-- Los mensajes entre la caseta y la casa no cambian.
--
-- Aplicar DESPUÉS de interfon_reglas_pasar.sql y convenios_pago.sql, y ANTES de publicar el código. Solo agrega una función y reemplaza cuatro con la misma
-- versión más esa condición: no toca tablas ni datos. El código anterior sigue funcionando: muestra el aviso que manda la base.
-- Una llamada que ya está sonando no se corta, y una entrada que la casa ya autorizó se puede registrar.
--
-- Para deshacer, antes o después de regresar el código:
--   volver a crear interfon_llamar (interfon_caseta.sql), e interfon_repetir, interfon_regla_de_llamada e interfon_usar_regla
--     (interfon_reglas_pasar.sql) como estaban, con «create or replace»;
--   drop function private.interfon_casa_bloqueada(uuid, text);

create function private.interfon_casa_bloqueada(p_condominio uuid, p_unidad text) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select b.por_morosidad or b.por_fondo from private.bloqueo_unidad(p_condominio, p_unidad) b), false)
$$;
revoke all on function private.interfon_casa_bloqueada(uuid, text) from public, anon, authenticated;

create or replace function public.interfon_llamar(p_condominio uuid, p_unidad text, p_visitante text, p_motivo text) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  nueva uuid; r uuid; n int := 0;
  v_visitante text := regexp_replace(trim(coalesce(p_visitante, '')), '\s+', ' ', 'g');
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_motivo is null or p_motivo not in ('visita', 'entrega', 'servicio') then raise exception 'Elige el motivo.' using errcode = 'P0001'; end if;
  if char_length(v_visitante) not between 2 and 80 then raise exception 'Escribe quién llega.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.unidades u where u.condominio_id = p_condominio and u.numero = p_unidad and u.activa) then
    raise exception 'La casa % no existe en este condominio.', left(coalesce(p_unidad, ''), 10) using errcode = 'P0001';
  end if;
  if private.interfon_casa_bloqueada(p_condominio, p_unidad) then
    raise exception 'La casa % está en «Unidades bloqueadas»: no se le llama. Se atiende solo si el residente acude a la caseta.', p_unidad using errcode = 'P0001';
  end if;
  -- Freno para que una casa no reciba avisos sin fin.
  if (select count(*) from public.interfon_llamadas l where l.condominio_id = p_condominio and l.unidad = p_unidad and l.creado_en > now() - interval '1 hour') >= 15 then
    raise exception 'Esta casa ya recibió muchos avisos en la última hora.' using errcode = 'P0001';
  end if;

  perform private.interfon_vencer(p_condominio, p_unidad);
  begin
    insert into public.interfon_llamadas (condominio_id, unidad, visitante, motivo, creada_por, expira_en)
    values (p_condominio, p_unidad, v_visitante, p_motivo, (select auth.uid()), now() + private.interfon_espera())
    returning id into nueva;
  exception when unique_violation then
    raise exception 'Ya se está llamando a esta casa.' using errcode = 'P0001';
  end;

  for r in select * from private.residentes_de_unidad(p_condominio, p_unidad) loop
    perform private.notificar_usuario(r, p_condominio, 'Llaman de la caseta',
      'Casa ' || p_unidad || ': ' || v_visitante || ' (' || p_motivo || '). Toca para responder.', '/residente/interfon/' || nueva);
    n := n + 1;
  end loop;
  -- Al fallar se deshace también la llamada: no queda registro de un aviso que nadie pudo recibir.
  if n = 0 then raise exception 'La casa % no tiene ninguna cuenta de residente: no se le puede avisar por aquí.', p_unidad using errcode = 'P0001'; end if;
  return nueva;
end $$;

create or replace function public.interfon_repetir(p_llamada uuid, p_reintento boolean default false) returns void
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  if l.regla_usada_en is not null then return; end if;
  if p_reintento then
    if l.estado not in ('llamando', 'sin_respuesta') or (l.estado = 'llamando' and l.expira_en > now()) then return; end if;
    if private.interfon_casa_bloqueada(l.condominio_id, l.unidad) then
      raise exception 'La casa % está en «Unidades bloqueadas»: no se le vuelve a llamar.', l.unidad using errcode = 'P0001';
    end if;
    if l.intentos >= 3 then raise exception 'Ya se intentó 3 veces.' using errcode = 'P0001'; end if;
    if l.creado_en < now() - interval '30 minutes' then raise exception 'Esta llamada ya es vieja: haz una nueva.' using errcode = 'P0001'; end if;
    begin
      update public.interfon_llamadas
      set estado = 'llamando', intentos = intentos + 1, avisado_en = now(), expira_en = now() + private.interfon_espera(),
          contestada_en = null, contestada_por = null
      where id = l.id;
    exception when unique_violation then
      raise exception 'Ya se está llamando a esta casa.' using errcode = 'P0001';
    end;
  else
    if l.estado <> 'llamando' or l.contestada_en is not null or l.expira_en <= now() or l.avisado_en > now() - interval '10 seconds' then return; end if;
    update public.interfon_llamadas set avisado_en = now() where id = l.id;
  end if;
  -- El mismo aviso vuelve a quedar pendiente de envío (lib/push.ts); no se crean avisos repetidos en la campana.
  update public.notificaciones n set push_enviado_en = null, titulo = 'Llaman de la caseta'
  where n.user_id in (select private.residentes_de_unidad(l.condominio_id, l.unidad)) and n.url = '/residente/interfon/' || l.id;
end $$;

create or replace function public.interfon_regla_de_llamada(p_llamada uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare l public.interfon_llamadas; v_regla text;
begin
  select * into l from public.interfon_llamadas where id = p_llamada;
  if not found or not (select private.tiene_rol(l.condominio_id, array['vigilante']::public.rol_tge[])) or l.creado_en < now() - interval '7 days' then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if l.estado not in ('llamando', 'sin_respuesta') then return null; end if;
  v_regla := (private.interfon_regla_casa(l.condominio_id, l.unidad, l.motivo)).regla;
  -- Con la casa bloqueada no vale ninguna regla; al registrar se vuelve a comprobar.
  return jsonb_build_object('regla', coalesce(v_regla, 'no_entra'), 'elegida', v_regla is not null, 'bloqueada', private.interfon_casa_bloqueada(l.condominio_id, l.unidad));
end $$;

create or replace function private.interfon_usar_regla(p_llamada uuid, p_condominio uuid, p_unidad text) returns text
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas; v_regla text;
begin
  -- Bloqueada: si la casa contesta tarde en este momento, gana quien llegó primero, y el otro ve en qué quedó.
  select * into l from public.interfon_llamadas where id = p_llamada and condominio_id = p_condominio and unidad = p_unidad for update;
  if not found or not private.interfon_activo(l.condominio_id) then raise exception 'Esa llamada no es de esta casa. Vuelve a llamar.' using errcode = 'P0001'; end if;
  if l.regla_usada_en is not null then raise exception 'Ya se registró con esta llamada. Si llega alguien más, vuelve a llamar.' using errcode = 'P0001'; end if;
  if l.contestada_en is not null or not (l.estado = 'sin_respuesta' or (l.estado = 'llamando' and l.expira_en <= now())) then
    raise exception 'La casa ya contestó o la llamada sigue en curso. Revisa la llamada.' using errcode = 'P0001';
  end if;
  if l.expira_en < now() - interval '2 hours' then raise exception 'Esta llamada ya es vieja. Vuelve a llamar.' using errcode = 'P0001'; end if;
  if private.interfon_casa_bloqueada(l.condominio_id, l.unidad) then
    raise exception 'La casa % está en «Unidades bloqueadas»: su regla no aplica. Se atiende solo si el residente acude a la caseta.', l.unidad using errcode = 'P0001';
  end if;
  v_regla := (private.interfon_regla_casa(l.condominio_id, l.unidad, l.motivo)).regla;
  if v_regla is null or v_regla not in ('pasar', 'puerta', 'vigilante') then
    raise exception 'La regla de la casa no permite registrar esta entrada. Vuelve a llamar.' using errcode = 'P0001';
  end if;
  update public.interfon_llamadas set estado = 'sin_respuesta', regla_aplicada = v_regla, regla_usada_en = now() where id = l.id;
  -- El aviso de la llamada queda como perdida, y ya no se puede responder desde él.
  perform private.interfon_actualizar_avisos(l.id, 'Llamada perdida de la caseta', false);
  return v_regla;
end $$;
