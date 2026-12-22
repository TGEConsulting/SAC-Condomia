-- Interfón de caseta con voz: un residente contesta y habla con la caseta antes de autorizar o no.
--
-- Aplicar ANTES de publicar el código que la usa. Solo agrega dos columnas opcionales, dos funciones y un disparador, y reemplaza
-- interfon_repetir con la misma versión más una condición. Sin las llaves del servicio de voz nada cambia en la app.
-- La voz no autoriza nada: la entrada se sigue decidiendo con los botones. No se graba ni se guarda la conversación;
-- aquí solo queda a qué hora se contestó y qué cuenta lo hizo. No se usa ningún teléfono.
--
-- Para deshacer (con el código ya retirado):
--   drop trigger interfon_fin_de_charla on public.interfon_llamadas;
--   drop function public.interfon_contestar(uuid), public.interfon_voz(uuid), private.interfon_charla(), private.interfon_fin_de_charla();
--   volver a crear public.interfon_repetir como está en interfon_caseta.sql;
--   alter table public.interfon_llamadas drop column contestada_en, drop column contestada_por;

set lock_timeout = '5s';

alter table public.interfon_llamadas
  add column contestada_en timestamptz,
  add column contestada_por uuid references auth.users(id) on delete set null;
-- Igual que respondida_por: quién contestó no lo ve la caseta.
grant select (contestada_en) on public.interfon_llamadas to authenticated;

-- Lo más que dura una conversación. También pone tope a lo que puede costar cada llamada.
create function private.interfon_charla() returns interval
language sql immutable set search_path to '' as $$ select interval '3 minutes' $$;

-- Al responder o cancelar se acaba también el tiempo para hablar. Sin esto, una llamada ya resuelta seguiría siendo la que
-- vence más tarde de esa casa, y taparía a la siguiente visita en la pantalla del residente, que muestra esa.
create function private.interfon_fin_de_charla() returns trigger
language plpgsql set search_path to '' as $$
begin
  new.expira_en := least(new.expira_en, now());
  return new;
end $$;
create trigger interfon_fin_de_charla before update of estado on public.interfon_llamadas for each row
  when (old.estado = 'llamando' and new.estado in ('autorizada', 'no_autorizada', 'cancelada') and new.contestada_en is not null)
  execute function private.interfon_fin_de_charla();

-- Contesta la llamada: el primero de la casa que contesta habla, y los demás celulares dejan de sonar.
-- La llamada sigue «llamando» (en curso) hasta que alguien autoriza o no, o se acaba el tiempo para hablar.
create function public.interfon_contestar(p_llamada uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas; yo uuid := (select auth.uid());
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  if not found or not (select private.es_residente_de_unidad(l.condominio_id, l.unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if l.estado in ('autorizada', 'no_autorizada') then return jsonb_build_object('resultado', 'ya_respondida'); end if;
  if l.estado = 'cancelada' then return jsonb_build_object('resultado', 'cancelada'); end if;
  if l.estado <> 'llamando' or l.expira_en <= now() then return jsonb_build_object('resultado', 'tarde'); end if;
  if l.contestada_en is not null then
    -- La misma cuenta puede volver a entrar si se le cortó; otra de la casa, no.
    return jsonb_build_object('resultado', case when l.contestada_por = yo then 'ok' else 'ya_contestada' end);
  end if;
  update public.interfon_llamadas set contestada_en = now(), contestada_por = yo, expira_en = now() + private.interfon_charla() where id = l.id;
  -- Los avisos pendientes de esta llamada ya no salen: nadie más tiene que correr a contestar.
  perform private.interfon_actualizar_avisos(l.id, 'Tu casa ya contestó a la caseta', false);
  return jsonb_build_object('resultado', 'ok');
end $$;

-- De qué lado puede hablar quien pregunta, y cuántos segundos quedan. Sin renglón: no puede hablar en esta llamada.
-- El servidor la consulta antes de dar cada pase para entrar a la conversación.
create function public.interfon_voz(p_llamada uuid) returns table (lado text, segundos int)
language sql stable security definer set search_path to '' as $$
  select v.lado, ceil(extract(epoch from l.expira_en - now()))::int
  from public.interfon_llamadas l
  cross join lateral (select case
    when l.contestada_por = (select auth.uid()) and private.es_residente_de_unidad(l.condominio_id, l.unidad) then 'casa'
    when private.tiene_rol(l.condominio_id, array['vigilante']::public.rol_tge[]) then 'caseta'
  end as lado) v
  where l.id = p_llamada and l.estado = 'llamando' and l.contestada_en is not null and l.expira_en > now()
    and v.lado is not null and private.interfon_activo(l.condominio_id)
$$;

-- Igual que en interfon_caseta.sql, con dos cambios: no se vuelve a avisar mientras hablan, y otro intento empieza sin contestar.
create or replace function public.interfon_repetir(p_llamada uuid, p_reintento boolean default false) returns void
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  if p_reintento then
    if l.estado not in ('llamando', 'sin_respuesta') or (l.estado = 'llamando' and l.expira_en > now()) then return; end if;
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

revoke all on function private.interfon_charla(), private.interfon_fin_de_charla() from public, anon, authenticated;
revoke all on function public.interfon_contestar(uuid), public.interfon_voz(uuid) from public, anon;
grant execute on function public.interfon_contestar(uuid), public.interfon_voz(uuid) to authenticated;
