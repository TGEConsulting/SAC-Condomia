-- Interfón de caseta: dos opciones más para cuando nadie contesta, que cada casa elige.
--   «pasar»:  visitas y proveedores entran (solo visita y servicio).
--   «puerta»: el repartidor entra a dejar el paquete en la puerta de la casa (solo entrega).
-- Si la casa no elige, se sigue sin dejar pasar. La llamada se queda «sin respuesta»: nadie autorizó. Lo que se registra
-- queda ligado a esa llamada, con la regla que se aplicó y la hora. Una llamada sirve para un solo registro.
-- Con la casa restringida por adeudo no aplican, igual que sus pases de visita y su paquetería.
--
-- Aplicar DESPUÉS de interfon_voz.sql y ANTES de publicar el código. Solo agrega columnas opcionales y valores permitidos, y
-- reemplaza cuatro funciones con la misma versión más una condición. El código anterior sigue funcionando con esto aplicado:
-- una regla que no conoce la trata como «no dejar pasar». No cambia ninguna regla ya elegida ni ninguna llamada ya hecha.
--
-- Para deshacer: regresar primero el código. Con eso basta: las casas que eligieron «pasar» o «puerta» quedan en «no dejar pasar».
-- Para quitarlo también de la base (se pierde qué entradas fueron por regla y las reglas nuevas que se hayan elegido):
--   drop trigger visitas_regla_alta on public.visitas; drop trigger visitas_regla_cambio on public.visitas; drop trigger paquetes_regla on public.paquetes;
--   drop function public.interfon_registrar_entrega_regla(uuid, text, text, text, text, text, text, text, text);
--   alter table public.visitas drop column interfon_regla_id; alter table public.paquetes drop column interfon_regla_id;
--   drop function private.visitas_usar_regla(), private.interfon_cuidar_regla(), private.interfon_usar_regla(uuid, uuid, text);
--   volver a crear interfon_responder (interfon_caseta.sql), interfon_repetir (interfon_voz.sql), interfon_guardar_regla_casa e
--     interfon_regla_de_llamada (interfon_reglas_casa.sql) como estaban;
--   alter table public.interfon_llamadas drop column regla_aplicada, drop column regla_usada_en;
--   delete from public.interfon_reglas_casa where regla in ('pasar', 'puerta'); y volver a poner las dos restricciones de
--     interfon_reglas_casa.sql en lugar de interfon_reglas_casa_opciones_check.

-- Si alguna tabla está ocupada, falla en 5 s en lugar de dejar en espera a la caseta.
set lock_timeout = '5s';

-- ---------------------------------------------------------------------------------------------------------
-- Opciones y para qué tipo sirve cada una
-- ---------------------------------------------------------------------------------------------------------

alter table public.interfon_reglas_casa add constraint interfon_reglas_casa_opciones_check check (
  regla in ('no_entra', 'administracion', 'vigilante')
  or (regla in ('caseta', 'puerta') and motivo = 'entrega')
  or (regla = 'pasar' and motivo in ('visita', 'servicio'))
) not valid;
alter table public.interfon_reglas_casa validate constraint interfon_reglas_casa_opciones_check;
alter table public.interfon_reglas_casa drop constraint interfon_reglas_casa_regla_check, drop constraint interfon_reglas_casa_caseta_check;

create or replace function public.interfon_guardar_regla_casa(p_condominio uuid, p_unidad text, p_motivo text, p_regla text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not (select private.es_residente_de_unidad(p_condominio, p_unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_motivo is null or p_motivo not in ('visita', 'entrega', 'servicio') then raise exception 'Elige para qué es la regla.' using errcode = 'P0001'; end if;
  if p_regla is null or p_regla not in ('no_entra', 'administracion', 'caseta', 'vigilante', 'pasar', 'puerta')
    or (p_regla in ('caseta', 'puerta') and p_motivo <> 'entrega') or (p_regla = 'pasar' and p_motivo = 'entrega') then
    raise exception 'Elige una opción.' using errcode = 'P0001';
  end if;
  -- De una en una por casa: dos personas a la vez dejan dos cambios en orden, no uno perdido.
  perform pg_advisory_xact_lock(hashtextextended('interfon_regla|' || p_condominio::text || '|' || p_unidad, 0));
  if coalesce((private.interfon_regla_casa(p_condominio, p_unidad, p_motivo)).regla, 'no_entra') = p_regla then return; end if;
  if (select count(*) from public.interfon_reglas_casa r where r.condominio_id = p_condominio and r.unidad = p_unidad and r.creado_en > now() - interval '1 hour') >= 20 then
    raise exception 'Hiciste muchos cambios seguidos. Espera un rato.' using errcode = 'P0001';
  end if;
  insert into public.interfon_reglas_casa (condominio_id, unidad, motivo, regla, puesta_por) values (p_condominio, p_unidad, p_motivo, p_regla, (select auth.uid()));
  -- Un solo aviso aunque se cambien los tres tipos juntos.
  if not exists (select 1 from public.notificaciones n where n.condominio_id = p_condominio and n.url = '/residente/interfon/reglas'
      and n.creado_en > now() - interval '10 minutes' and n.leida_en is null
      and n.user_id in (select u from private.residentes_de_unidad(p_condominio, p_unidad) u where u <> (select auth.uid()))) then
    perform private.avisar_unidad(p_condominio, p_unidad, 'Cambiaron las reglas de tu casa', 'Lo que hace la caseta si nadie contesta. Toca para verlas.', '/residente/interfon/reglas');
  end if;
end $$;

create or replace function public.interfon_regla_de_llamada(p_llamada uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare l public.interfon_llamadas; v_regla text; v_bloqueada boolean := false;
begin
  select * into l from public.interfon_llamadas where id = p_llamada;
  if not found or not (select private.tiene_rol(l.condominio_id, array['vigilante']::public.rol_tge[])) or l.creado_en < now() - interval '7 days' then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if l.estado not in ('llamando', 'sin_respuesta') then return null; end if;
  v_regla := (private.interfon_regla_casa(l.condominio_id, l.unidad, l.motivo)).regla;
  -- El bloqueo por adeudo manda sobre estas reglas; al registrar se vuelve a comprobar. «Que decida el vigilante» sigue igual.
  if v_regla in ('caseta', 'pasar', 'puerta') then
    select b.por_morosidad or b.por_fondo into v_bloqueada from private.bloqueo_unidad(l.condominio_id, l.unidad) b;
  end if;
  return jsonb_build_object('regla', coalesce(v_regla, 'no_entra'), 'elegida', v_regla is not null, 'bloqueada', coalesce(v_bloqueada, false));
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Rastro: qué regla se aplicó, cuándo, y qué se registró con ella
-- ---------------------------------------------------------------------------------------------------------

alter table public.interfon_llamadas
  add column regla_aplicada text,
  add column regla_usada_en timestamptz,
  -- Una regla solo se aplica a una llamada que nadie contestó: nunca se confunde con una autorizada.
  add constraint interfon_llamadas_regla_check check (
    (regla_aplicada is null) = (regla_usada_en is null)
    and (regla_aplicada is null or (estado = 'sin_respuesta' and regla_aplicada in ('pasar', 'puerta', 'vigilante')))
  ) not valid;
alter table public.interfon_llamadas validate constraint interfon_llamadas_regla_check;
grant select (regla_aplicada, regla_usada_en) on public.interfon_llamadas to authenticated;

alter table public.visitas add column interfon_regla_id uuid references public.interfon_llamadas(id) on delete set null;
create index visitas_interfon_regla_idx on public.visitas (interfon_regla_id) where interfon_regla_id is not null;
alter table public.paquetes add column interfon_regla_id uuid references public.interfon_llamadas(id) on delete set null;
create index paquetes_interfon_regla_idx on public.paquetes (interfon_regla_id) where interfon_regla_id is not null;

-- Aplica la regla de la casa a una llamada que nadie contestó, una sola vez. Comprueba todo aquí, no en la pantalla.
create function private.interfon_usar_regla(p_llamada uuid, p_condominio uuid, p_unidad text) returns text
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
  v_regla := (private.interfon_regla_casa(l.condominio_id, l.unidad, l.motivo)).regla;
  if v_regla is null or v_regla not in ('pasar', 'puerta', 'vigilante')
     or (v_regla <> 'vigilante' and exists (select 1 from private.bloqueo_unidad(l.condominio_id, l.unidad) b where b.por_morosidad or b.por_fondo)) then
    raise exception 'La regla de la casa no permite registrar esta entrada. Vuelve a llamar.' using errcode = 'P0001';
  end if;
  update public.interfon_llamadas set estado = 'sin_respuesta', regla_aplicada = v_regla, regla_usada_en = now() where id = l.id;
  -- El aviso de la llamada queda como perdida, y ya no se puede responder desde él.
  perform private.interfon_actualizar_avisos(l.id, 'Llamada perdida de la caseta', false);
  return v_regla;
end $$;

-- La caseta escribe directo en `visitas`. Es AFTER para no gastar la llamada cuando visitas_sin_duplicados descarta un doble toque.
create function private.visitas_usar_regla() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  -- Los residentes también pueden escribir en `visitas` (sus pases): la regla solo la aplica la caseta.
  if not (select private.tiene_rol(new.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if new.estado <> 'ingreso' or new.interfon_llamada_id is not null then raise exception 'La regla de la casa solo sirve para registrar una entrada.' using errcode = 'P0001'; end if;
  if coalesce(trim(new.foto_ine), '') = '' or coalesce(trim(new.vehiculo), '') = '' then raise exception 'Faltan la foto de la INE o la placa.' using errcode = 'P0001'; end if;
  perform private.interfon_usar_regla(new.interfon_regla_id, new.condominio_id, new.unidad);
  return null;
end $$;
create trigger visitas_regla_alta after insert on public.visitas
  for each row when (new.interfon_regla_id is not null) execute function private.visitas_usar_regla();

-- «Entró por regla de la casa» no se pone, se quita ni se pasa a otra casa a mano.
create function private.interfon_cuidar_regla() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_antes uuid;
begin
  if tg_op = 'UPDATE' then v_antes := old.interfon_regla_id; end if;
  if new.interfon_regla_id is not null and new.interfon_regla_id is distinct from v_antes then
    -- Solo dentro de la misma operación que aplicó la regla (regla_usada_en = now()): así lo hace interfon_registrar_entrega_regla.
    if tg_table_name = 'paquetes' and v_antes is null and exists (select 1 from public.interfon_llamadas l
      where l.id = new.interfon_regla_id and l.condominio_id = new.condominio_id and l.unidad = new.unidad and l.regla_usada_en = now()) then return new; end if;
  elsif new.interfon_regla_id is null then
    -- Al borrarse la llamada por antigüedad, la base quita el enlace sola.
    if v_antes is null or not exists (select 1 from public.interfon_llamadas l where l.id = v_antes) then return new; end if;
  elsif new.unidad is not distinct from old.unidad and new.condominio_id is not distinct from old.condominio_id then
    return new;
  end if;
  raise exception 'El registro de una entrada por regla de la casa no se puede cambiar.' using errcode = 'P0001';
end $$;
create trigger visitas_regla_cambio before update of interfon_regla_id, unidad, condominio_id on public.visitas
  for each row when (old.interfon_regla_id is not null or new.interfon_regla_id is not null) execute function private.interfon_cuidar_regla();
create trigger paquetes_regla before insert or update of interfon_regla_id, unidad, condominio_id on public.paquetes
  for each row execute function private.interfon_cuidar_regla();

-- Entrega que nadie contestó y que la regla deja registrar: aplica la regla y registra con la función de siempre, todo o nada.
-- Queda «no autorizada por el residente». Con «puerta», el modo es siempre «puerta».
create function public.interfon_registrar_entrega_regla(p_llamada uuid, p_mensajeria text, p_guia text, p_nota text, p_placa text, p_foto_placa text, p_foto_ine text, p_repartidor text, p_modo text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas; v_regla text; v_modo text; r jsonb;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  if l.motivo <> 'entrega' then raise exception 'Esta llamada no es de una entrega.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_foto_ine), '') = '' or coalesce(trim(p_placa), '') = '' then raise exception 'Faltan la foto de la INE o la placa.' using errcode = 'P0001'; end if;
  v_regla := private.interfon_usar_regla(l.id, l.condominio_id, l.unidad);
  v_modo := case when v_regla = 'puerta' then 'puerta' else p_modo end;
  r := public.registrar_paquete_caseta(p_condominio => l.condominio_id, p_unidades => array[l.unidad], p_mensajeria => p_mensajeria, p_guia => p_guia, p_nota => p_nota,
    p_placa => p_placa, p_foto_placa => p_foto_placa, p_foto_ine => p_foto_ine, p_repartidor => p_repartidor, p_autorizada => false, p_modo => v_modo);
  -- El renglón y los avisos que acaba de crear esa función llevan la hora de esta misma operación.
  update public.paquetes p set interfon_regla_id = l.id
  where p.condominio_id = l.condominio_id and p.unidad = l.unidad and p.origen = 'caseta' and p.creado_en = now() and p.interfon_regla_id is null;
  if v_regla = 'puerta' then
    -- El aviso de siempre dice «en vigilancia», y este paquete va a la puerta de la casa.
    update public.notificaciones n set titulo = 'Tu paquete va a la puerta de tu casa',
      cuerpo = 'Unidad ' || l.unidad || ': ' || coalesce(nullif(trim(p_mensajeria), ''), 'entrega') || '. Nadie contestó y así lo pide la regla de tu casa.'
    where n.condominio_id = l.condominio_id and n.creado_en = now() and n.url = '/residente/visitas' and n.titulo = 'Llegó una entrega para tu unidad'
      and n.user_id in (select private.residentes_de_unidad(l.condominio_id, l.unidad));
  end if;
  return r;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Con la entrada ya registrada por la regla, ni se responde ni se vuelve a llamar con esa llamada. Lo demás queda igual.
-- ---------------------------------------------------------------------------------------------------------

create or replace function public.interfon_responder(p_llamada uuid, p_autoriza boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  if not found or not (select private.es_residente_de_unidad(l.condominio_id, l.unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_autoriza is null then raise exception 'Falta la respuesta.' using errcode = 'P0001'; end if;
  if l.estado in ('autorizada', 'no_autorizada') then return jsonb_build_object('resultado', 'ya_respondida', 'estado', l.estado); end if;
  if l.estado = 'cancelada' then return jsonb_build_object('resultado', 'cancelada', 'estado', l.estado); end if;
  -- Ya entró por la regla de la casa: una respuesta de ahora no cambia nada, y la llamada se queda «sin respuesta».
  if l.regla_usada_en is not null or l.expira_en < now() - interval '5 minutes' then return jsonb_build_object('resultado', 'tarde', 'estado', 'sin_respuesta'); end if;

  update public.interfon_llamadas
  set estado = case when p_autoriza then 'autorizada' else 'no_autorizada' end, respondida_por = (select auth.uid()), respondida_en = now()
  where id = l.id returning * into l;
  perform private.interfon_actualizar_avisos(l.id, case when p_autoriza then 'Entrada autorizada' else 'Entrada no autorizada' end, true);
  -- Aviso al vigilante que llamó, por si ya salió de la pantalla de la llamada.
  if l.creada_por is not null and l.creada_por <> (select auth.uid()) then
    perform private.notificar_usuario(l.creada_por, l.condominio_id,
      'Casa ' || l.unidad || case when p_autoriza then ': autorizado' else ': NO autorizado' end,
      l.visitante || ' (' || l.motivo || ')', '/vigilante/interfon/llamada/' || l.id);
  end if;
  return jsonb_build_object('resultado', 'ok', 'estado', l.estado);
end $$;

create or replace function public.interfon_repetir(p_llamada uuid, p_reintento boolean default false) returns void
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  if l.regla_usada_en is not null then return; end if;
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

revoke all on function private.interfon_usar_regla(uuid, uuid, text), private.visitas_usar_regla(), private.interfon_cuidar_regla() from public, anon, authenticated;
revoke all on function public.interfon_registrar_entrega_regla(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.interfon_registrar_entrega_regla(uuid, text, text, text, text, text, text, text, text) to authenticated;
