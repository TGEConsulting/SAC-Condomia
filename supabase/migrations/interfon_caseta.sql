-- Interfón de caseta, fase 1: el vigilante avisa a una casa, un residente autoriza (o no) desde su celular
-- y los dos pueden enviarse mensajes cortos. Sin voz.
--
-- Aplicar ANTES de publicar el código. Solo agrega: tres tablas nuevas y una columna opcional en `visitas`.
-- El módulo «interfon» va en Pro, Premium y Empresarial (src/lib/modulos.ts), pero en los condominios que ya existen
-- sigue apagado hasta prenderlo en el Panel maestro. Las funciones lo comprueban aquí, en la base.
-- No se guarda ni se muestra ningún teléfono: el aviso va a las cuentas de residente de la casa.
--
-- Para deshacer (con el código ya retirado):
--   select cron.unschedule('interfon-diario');
--   drop trigger visitas_interfon_alta on public.visitas; drop trigger visitas_interfon_cambio on public.visitas;
--   alter table public.visitas drop column interfon_llamada_id;
--   drop function private.interfon_llamada_de_caseta(uuid);  -- devuelve un renglón de la tabla: va antes que ella
--   drop table public.interfon_mensajes, public.interfon_llamadas, public.interfon_config;
--   update public.prueba_config set modulos = modulos - 'interfon';
--   y las demás funciones public.interfon_* y private.interfon_*, private.visitas_validar_interfon.

-- Si `visitas` o auth.users están ocupadas, falla en 5 s en lugar de dejar en espera a la caseta y los inicios de sesión.
set lock_timeout = '5s';

-- ---------------------------------------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------------------------------------

create table public.interfon_llamadas (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  visitante text not null check (char_length(visitante) between 2 and 80),
  motivo text not null check (motivo in ('visita', 'entrega', 'servicio')),
  estado text not null default 'llamando' check (estado in ('llamando', 'autorizada', 'no_autorizada', 'sin_respuesta', 'cancelada')),
  intentos smallint not null default 1 check (intentos between 1 and 3),
  avisado_en timestamptz not null default now(),   -- último envío del aviso al celular
  expira_en timestamptz not null,                  -- fin de la espera del intento actual
  creada_por uuid references auth.users(id) on delete set null,
  respondida_por uuid references auth.users(id) on delete set null,
  respondida_en timestamptz,
  usada_en timestamptz,                            -- cuándo se registró la entrada o entrega que se autorizó
  creado_en timestamptz not null default now(),
  -- Solo una respuesta de un residente autoriza: sin respuesta nunca cuenta como autorizada.
  constraint interfon_llamadas_respuesta_check check ((estado in ('autorizada', 'no_autorizada')) = (respondida_en is not null)),
  constraint interfon_llamadas_usada_check check (usada_en is null or estado = 'autorizada')
);
-- Una casa solo puede tener una llamada en curso, aunque llamen dos vigilantes a la vez.
create unique index interfon_llamadas_en_curso_idx on public.interfon_llamadas (condominio_id, unidad) where estado = 'llamando';
create index interfon_llamadas_condominio_idx on public.interfon_llamadas (condominio_id, creado_en desc);
create index interfon_llamadas_unidad_idx on public.interfon_llamadas (condominio_id, unidad, creado_en desc);

create table public.interfon_mensajes (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  de text not null check (de in ('caseta', 'casa')),
  texto text not null check (char_length(texto) between 1 and 300),
  autor_id uuid references auth.users(id) on delete set null,
  leido_en timestamptz,
  creado_en timestamptz not null default now()
);
create index interfon_mensajes_hilo_idx on public.interfon_mensajes (condominio_id, unidad, creado_en desc);

-- Qué hace la caseta si nadie contesta: lo elige cada condominio. Sin renglón vale «no_entra».
-- Ninguna opción convierte una llamada sin respuesta en autorizada; solo cambia lo que la caseta ve y puede abrir.
create table public.interfon_config (
  condominio_id uuid primary key references public.condominios(id) on delete cascade,
  sin_respuesta text not null default 'no_entra' check (sin_respuesta in ('no_entra', 'administracion', 'vigilante')),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references auth.users(id) on delete set null
);

-- Qué llamada autorizó una entrada. Que ya se usó queda en la llamada (usada_en), donde la caseta no puede escribir.
alter table public.visitas add column interfon_llamada_id uuid references public.interfon_llamadas(id) on delete set null;
create index visitas_interfon_llamada_idx on public.visitas (interfon_llamada_id) where interfon_llamada_id is not null;

-- ---------------------------------------------------------------------------------------------------------
-- Permisos: la aplicación solo lee. Todo lo que se escribe pasa por las funciones de abajo.
-- ---------------------------------------------------------------------------------------------------------

alter table public.interfon_llamadas enable row level security;
alter table public.interfon_mensajes enable row level security;
alter table public.interfon_config enable row level security;
revoke all on public.interfon_llamadas from anon, authenticated;
revoke all on public.interfon_mensajes from anon, authenticated;
revoke all on public.interfon_config from anon, authenticated;
grant select (condominio_id, sin_respuesta) on public.interfon_config to authenticated;
-- Sin creada_por ni respondida_por: quién contestó solo lo ve la administración (interfon_personas).
grant select (id, condominio_id, unidad, visitante, motivo, estado, intentos, expira_en, respondida_en, usada_en, creado_en) on public.interfon_llamadas to authenticated;
-- Sin autor_id: cada lado ve «Caseta» o «Casa», no qué cuenta escribió.
grant select (id, condominio_id, unidad, de, texto, leido_en, creado_en) on public.interfon_mensajes to authenticated;

-- Módulo prendido y condominio activo. Apagado si no hay dato, igual que en src/lib/modulos.ts.
create function private.interfon_activo(cid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.condominios c where c.id = cid and c.estatus = 'activo' and c.modulos ->> 'interfon' = 'true')
$$;

-- La casa ve lo ocurrido desde que esa persona tiene cuenta en ella: quien se muda no lee lo de quienes vivían antes.
create function private.interfon_ve_casa(cid uuid, u text, cuando timestamptz) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.inscripciones i
    where i.user_id = (select auth.uid()) and i.condominio_id = cid and i.unidad = u and i.rol = 'residente' and i.estado = 'activo' and i.creado_en <= cuando)
$$;

-- Llamadas: la casa, la administración (bitácora) y la caseta, que ve los últimos 7 días, igual que con las visitas.
create policy interfon_llamadas_sel on public.interfon_llamadas for select to authenticated using (
  (select private.interfon_activo(interfon_llamadas.condominio_id))
  and (
    (select private.interfon_ve_casa(interfon_llamadas.condominio_id, interfon_llamadas.unidad, interfon_llamadas.creado_en))
    or (select private.tiene_rol(interfon_llamadas.condominio_id, array['administrador']::public.rol_tge[]))
    or (select private.es_superadmin())
    or (
      creado_en >= now() - interval '7 days'
      and (select private.tiene_rol(interfon_llamadas.condominio_id, array['vigilante']::public.rol_tge[]))
    )
  )
);

-- Mensajes: la casa, la caseta (7 días) y la administración, que solo lee: no escribe ni los marca como leídos.
-- El comité no los lee, y quien administra la plataforma tampoco los ve desde la aplicación.
create policy interfon_mensajes_sel on public.interfon_mensajes for select to authenticated using (
  (select private.interfon_activo(interfon_mensajes.condominio_id))
  and (
    (select private.interfon_ve_casa(interfon_mensajes.condominio_id, interfon_mensajes.unidad, interfon_mensajes.creado_en))
    or (select private.tiene_rol(interfon_mensajes.condominio_id, array['administrador']::public.rol_tge[]))
    or (
      creado_en >= now() - interval '7 days'
      and (select private.tiene_rol(interfon_mensajes.condominio_id, array['vigilante']::public.rol_tge[]))
    )
  )
);

-- La regla la leen la caseta, que la sigue, y la administración, que la elige.
create policy interfon_config_sel on public.interfon_config for select to authenticated using (
  (select private.tiene_rol(interfon_config.condominio_id, array['administrador', 'vigilante']::public.rol_tge[]))
);

-- ---------------------------------------------------------------------------------------------------------
-- Funciones internas
-- ---------------------------------------------------------------------------------------------------------

-- Segundos que dura cada intento. El aviso se repite dentro de este tiempo.
create function private.interfon_espera() returns interval
language sql immutable set search_path to '' as $$ select interval '40 seconds' $$;

-- La campana y el celular del residente muestran el final de la llamada en el mismo aviso, sin crear otro.
create function private.interfon_actualizar_avisos(p_llamada uuid, p_titulo text, p_leido boolean) returns void
language sql security definer set search_path to '' as $$
  update public.notificaciones n
  set titulo = p_titulo, leida_en = case when p_leido then coalesce(n.leida_en, now()) else n.leida_en end,
      push_enviado_en = coalesce(n.push_enviado_en, now())
  from public.interfon_llamadas l
  where l.id = p_llamada
    and n.user_id in (select private.residentes_de_unidad(l.condominio_id, l.unidad))
    and n.url = '/residente/interfon/' || l.id
$$;

-- Cierra como «sin respuesta» las llamadas cuyo tiempo terminó y deja el aviso como llamada perdida.
create function private.interfon_vencer(p_condominio uuid default null, p_unidad text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare x uuid;
begin
  for x in
    update public.interfon_llamadas set estado = 'sin_respuesta'
    where estado = 'llamando' and expira_en <= now()
      and (p_condominio is null or condominio_id = p_condominio)
      and (p_unidad is null or unidad = p_unidad)
    returning id
  loop
    perform private.interfon_actualizar_avisos(x, 'Llamada perdida de la caseta', false);
  end loop;
end $$;

-- La llamada, bloqueada para cambiarla, solo si quien pide es vigilante de ese condominio.
create function private.interfon_llamada_de_caseta(p_llamada uuid) returns public.interfon_llamadas
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  -- Mismo mensaje si no existe o si es de otro condominio: no se revela cuál de las dos.
  if not found or not (select private.tiene_rol(l.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  return l;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Caseta
-- ---------------------------------------------------------------------------------------------------------

-- Casas del condominio y si se les puede avisar. No devuelve nombres, correos, teléfonos ni cuántas cuentas hay.
create function public.interfon_casas(p_condominio uuid) returns table (unidad text, aviso text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  return query
  select u.numero,
    case when count(i.user_id) = 0 then 'sin_cuenta' when count(s.id) = 0 then 'sin_avisos' else 'con_avisos' end
  from public.unidades u
  left join public.inscripciones i on i.condominio_id = u.condominio_id and i.unidad = u.numero and i.rol = 'residente' and i.estado = 'activo'
  left join public.suscripciones_push s on s.user_id = i.user_id
  where u.condominio_id = p_condominio and u.activa
  group by u.numero
  order by lpad(u.numero, 8, '0');
end $$;

-- Un renglón por casa con su último mensaje y cuántos faltan de leer. Corre con los permisos de quien pregunta.
create function public.interfon_hilos(p_condominio uuid) returns table (unidad text, de text, texto text, creado_en timestamptz, sin_leer bigint)
language sql stable security invoker set search_path to '' as $$
  select distinct on (m.unidad) m.unidad, m.de, m.texto, m.creado_en,
    count(*) filter (where m.de = 'casa' and m.leido_en is null) over (partition by m.unidad)
  from public.interfon_mensajes m
  where m.condominio_id = p_condominio
  order by m.unidad, m.creado_en desc
$$;

create function public.interfon_llamar(p_condominio uuid, p_unidad text, p_visitante text, p_motivo text) returns uuid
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

-- Vuelve a mandar el aviso al celular. Sin p_reintento lo repite dentro de la espera (lo pide solo la pantalla);
-- con p_reintento abre una espera nueva después de una llamada sin respuesta, hasta 3 intentos.
create function public.interfon_repetir(p_llamada uuid, p_reintento boolean default false) returns void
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
      set estado = 'llamando', intentos = intentos + 1, avisado_en = now(), expira_en = now() + private.interfon_espera()
      where id = l.id;
    exception when unique_violation then
      raise exception 'Ya se está llamando a esta casa.' using errcode = 'P0001';
    end;
  else
    if l.estado <> 'llamando' or l.expira_en <= now() or l.avisado_en > now() - interval '10 seconds' then return; end if;
    update public.interfon_llamadas set avisado_en = now() where id = l.id;
  end if;
  -- El mismo aviso vuelve a quedar pendiente de envío (lib/push.ts); no se crean avisos repetidos en la campana.
  update public.notificaciones n set push_enviado_en = null, titulo = 'Llaman de la caseta'
  where n.user_id in (select private.residentes_de_unidad(l.condominio_id, l.unidad)) and n.url = '/residente/interfon/' || l.id;
end $$;

-- Termina la llamada. Con p_cancelar, la cancela el vigilante. Sin él, solo la cierra si su tiempo ya se acabó: lo pide
-- la pantalla al llegar a cero, y manda el reloj de la base, no el del celular de la caseta.
create function public.interfon_cerrar(p_llamada uuid, p_cancelar boolean default true) returns void
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  if l.estado <> 'llamando' then return; end if;
  if l.expira_en <= now() then
    update public.interfon_llamadas set estado = 'sin_respuesta' where id = l.id;
  elsif p_cancelar then
    update public.interfon_llamadas set estado = 'cancelada' where id = l.id;
  else
    return;
  end if;
  perform private.interfon_actualizar_avisos(l.id, 'Llamada perdida de la caseta', false);
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Residente
-- ---------------------------------------------------------------------------------------------------------

-- La primera respuesta de la casa es la que vale. Se admite hasta 5 minutos después de la espera, porque abrir el
-- celular y la app puede tomar más de 40 segundos; el vigilante ve la respuesta tardía en su pantalla.
create function public.interfon_responder(p_llamada uuid, p_autoriza boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  if not found or not (select private.es_residente_de_unidad(l.condominio_id, l.unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_autoriza is null then raise exception 'Falta la respuesta.' using errcode = 'P0001'; end if;
  if l.estado in ('autorizada', 'no_autorizada') then return jsonb_build_object('resultado', 'ya_respondida', 'estado', l.estado); end if;
  if l.estado = 'cancelada' then return jsonb_build_object('resultado', 'cancelada', 'estado', l.estado); end if;
  if l.expira_en < now() - interval '5 minutes' then return jsonb_build_object('resultado', 'tarde', 'estado', 'sin_respuesta'); end if;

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

-- ---------------------------------------------------------------------------------------------------------
-- Mensajes (un hilo por casa)
-- ---------------------------------------------------------------------------------------------------------

create function private.interfon_exigir_lado(p_condominio uuid, p_unidad text, p_de text) returns void
language plpgsql stable security definer set search_path to '' as $$
begin
  if not coalesce(case p_de
    when 'caseta' then (select private.tiene_rol(p_condominio, array['vigilante']::public.rol_tge[]))
      and exists (select 1 from public.unidades u where u.condominio_id = p_condominio and u.numero = p_unidad and u.activa)
    when 'casa' then (select private.es_residente_de_unidad(p_condominio, p_unidad))
  end, false) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
end $$;

create function public.interfon_enviar(p_condominio uuid, p_unidad text, p_de text, p_texto text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_texto text := trim(coalesce(p_texto, '')); v_avisar boolean;
begin
  perform private.interfon_exigir_lado(p_condominio, p_unidad, p_de);
  if char_length(v_texto) not between 1 and 300 then raise exception 'El mensaje debe tener entre 1 y 300 letras.' using errcode = 'P0001'; end if;
  -- Uno por uno en cada hilo: así muchos envíos a la vez no se saltan el freno ni avisan varias veces.
  perform pg_advisory_xact_lock(hashtextextended(p_condominio::text || '|' || p_unidad || '|' || p_de, 0));
  if (select count(*) filter (where m.creado_en > now() - interval '1 minute') >= 10 or count(*) >= 60
      from public.interfon_mensajes m where m.condominio_id = p_condominio and m.unidad = p_unidad and m.de = p_de and m.creado_en > now() - interval '1 hour') then
    raise exception 'Espera un momento antes de enviar otro mensaje.' using errcode = 'P0001';
  end if;
  -- Varios mensajes seguidos hacen sonar el celular una vez, no una por mensaje.
  v_avisar := not exists (select 1 from public.interfon_mensajes m where m.condominio_id = p_condominio and m.unidad = p_unidad and m.de = p_de and m.leido_en is null and m.creado_en > now() - interval '1 minute');
  insert into public.interfon_mensajes (condominio_id, unidad, de, texto, autor_id) values (p_condominio, p_unidad, p_de, v_texto, (select auth.uid()));
  if v_avisar then
    -- El texto no va en el aviso: no aparece en la pantalla bloqueada ni se copia a otra tabla.
    if p_de = 'caseta' then
      perform private.avisar_unidad(p_condominio, p_unidad, 'Mensaje de la caseta', 'Casa ' || p_unidad || '. Toca para leerlo.', '/residente/interfon');
    else
      perform private.avisar_roles(p_condominio, array['vigilante'], 'Mensaje de la casa ' || p_unidad, 'Toca para leerlo.', '/vigilante/interfon');
    end if;
  end if;
end $$;

-- Marca como leídos los mensajes del otro lado.
create function public.interfon_leer(p_condominio uuid, p_unidad text, p_de text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform private.interfon_exigir_lado(p_condominio, p_unidad, p_de);
  update public.interfon_mensajes set leido_en = now()
  where condominio_id = p_condominio and unidad = p_unidad and de <> p_de and leido_en is null;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- La entrada o entrega que se registra con una autorización: una autorización, un registro
-- ---------------------------------------------------------------------------------------------------------

-- Gasta la autorización. Falla si no es de esa casa, ya se usó o tiene más de 2 horas.
create function private.interfon_usar(p_llamada uuid, p_condominio uuid, p_unidad text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update public.interfon_llamadas set usada_en = now()
  where id = p_llamada and condominio_id = p_condominio and unidad = p_unidad and estado = 'autorizada'
    and usada_en is null and respondida_en > now() - interval '2 hours' and private.interfon_activo(condominio_id);
  if not found then
    raise exception 'La autorización de esa casa ya se usó o ya no es válida. Vuelve a llamar.' using errcode = 'P0001';
  end if;
end $$;

-- La caseta escribe directo en `visitas`, así que la regla vive aquí. Es AFTER para no gastar la autorización
-- cuando visitas_sin_duplicados descarta un doble toque.
create function private.visitas_validar_interfon() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'ingreso' then raise exception 'Una autorización del interfón solo sirve para registrar una entrada.' using errcode = 'P0001'; end if;
    perform private.interfon_usar(new.interfon_llamada_id, new.condominio_id, new.unidad);
  elsif (new.interfon_llamada_id is not null and new.interfon_llamada_id is distinct from old.interfon_llamada_id)
     or (old.interfon_llamada_id is not null and (new.unidad is distinct from old.unidad or new.condominio_id is distinct from old.condominio_id)) then
    raise exception 'La autorización de una entrada no se puede cambiar.' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger visitas_interfon_alta after insert on public.visitas
  for each row when (new.interfon_llamada_id is not null) execute function private.visitas_validar_interfon();
create trigger visitas_interfon_cambio after update of interfon_llamada_id, unidad, condominio_id on public.visitas
  for each row when (old.interfon_llamada_id is not null or new.interfon_llamada_id is not null) execute function private.visitas_validar_interfon();

-- Entrega autorizada por el interfón: gasta la autorización y registra el paquete con la función de siempre, todo o nada.
create function public.interfon_registrar_entrega(p_llamada uuid, p_mensajeria text, p_guia text, p_nota text, p_placa text, p_foto_placa text, p_foto_ine text, p_repartidor text, p_modo text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas;
begin
  l := private.interfon_llamada_de_caseta(p_llamada);
  perform private.interfon_usar(l.id, l.condominio_id, l.unidad);
  return public.registrar_paquete_caseta(p_condominio => l.condominio_id, p_unidades => array[l.unidad], p_mensajeria => p_mensajeria, p_guia => p_guia, p_nota => p_nota,
    p_placa => p_placa, p_foto_placa => p_foto_placa, p_foto_ine => p_foto_ine, p_repartidor => p_repartidor, p_autorizada => true, p_modo => p_modo);
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Administración: regla de su condominio y bitácora
-- ---------------------------------------------------------------------------------------------------------

create function public.interfon_guardar_regla(p_condominio uuid, p_regla text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_regla is null or p_regla not in ('no_entra', 'administracion', 'vigilante') then raise exception 'Elige una regla.' using errcode = 'P0001'; end if;
  insert into public.interfon_config (condominio_id, sin_respuesta, actualizado_por) values (p_condominio, p_regla, (select auth.uid()))
  on conflict (condominio_id) do update set sin_respuesta = excluded.sin_respuesta, actualizado_por = excluded.actualizado_por, actualizado_en = now();
end $$;

-- Nombre de quien llamó y de quien respondió. Solo para la administración del condominio de cada llamada.
create function public.interfon_personas(p_llamadas uuid[]) returns table (id uuid, llamo text, respondio text)
language sql stable security definer set search_path to '' as $$
  select l.id, a.nombre, b.nombre
  from public.interfon_llamadas l
  left join public.perfiles a on a.id = l.creada_por
  left join public.perfiles b on b.id = l.respondida_por
  where l.id = any (p_llamadas[1:200])
    and (select private.tiene_rol(l.condominio_id, array['administrador']::public.rol_tge[]))
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Limpieza diaria
-- ---------------------------------------------------------------------------------------------------------

-- Llamadas y mensajes se guardan los mismos días que las bitácoras (Panel maestro › Retención, hoy 90), también si esa política se apaga.
create function private.interfon_diario() returns void
language plpgsql security definer set search_path to '' as $$
declare v_dias int := coalesce((select dias from public.politica_retencion where clave = 'bitacoras'), 90);
begin
  perform private.interfon_vencer();
  delete from public.interfon_mensajes where creado_en < now() - make_interval(days => v_dias);
  delete from public.interfon_llamadas where creado_en < now() - make_interval(days => v_dias);
  delete from public.notificaciones where creado_en < now() - make_interval(days => v_dias)
    and (url like '/residente/interfon%' or url like '/vigilante/interfon%');
end $$;
select cron.schedule('interfon-diario', '40 12 * * *', 'select private.interfon_diario()');

-- Las pruebas gratis que se abran desde ahora incluyen el interfón si su plan lo trae. No cambia las que ya están abiertas.
update public.prueba_config set modulos = modulos || '{"interfon": true}'::jsonb where plan in ('pro', 'premium', 'empresarial');

-- ---------------------------------------------------------------------------------------------------------
-- Quién puede ejecutar cada función
-- ---------------------------------------------------------------------------------------------------------

revoke all on function private.interfon_activo(uuid), private.interfon_ve_casa(uuid, text, timestamptz) from public, anon;
grant execute on function private.interfon_activo(uuid), private.interfon_ve_casa(uuid, text, timestamptz) to authenticated; -- las usan las políticas de lectura
revoke all on function private.interfon_espera(), private.interfon_actualizar_avisos(uuid, text, boolean),
  private.interfon_vencer(uuid, text), private.interfon_usar(uuid, uuid, text), private.interfon_llamada_de_caseta(uuid), private.interfon_exigir_lado(uuid, text, text),
  private.interfon_diario(), private.visitas_validar_interfon() from public, anon, authenticated;
revoke all on function public.interfon_casas(uuid), public.interfon_llamar(uuid, text, text, text), public.interfon_repetir(uuid, boolean),
  public.interfon_cerrar(uuid, boolean), public.interfon_responder(uuid, boolean), public.interfon_enviar(uuid, text, text, text),
  public.interfon_leer(uuid, text, text), public.interfon_hilos(uuid), public.interfon_personas(uuid[]), public.interfon_guardar_regla(uuid, text),
  public.interfon_registrar_entrega(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.interfon_casas(uuid), public.interfon_llamar(uuid, text, text, text), public.interfon_repetir(uuid, boolean),
  public.interfon_cerrar(uuid, boolean), public.interfon_responder(uuid, boolean), public.interfon_enviar(uuid, text, text, text),
  public.interfon_leer(uuid, text, text), public.interfon_hilos(uuid), public.interfon_personas(uuid[]), public.interfon_guardar_regla(uuid, text),
  public.interfon_registrar_entrega(uuid, text, text, text, text, text, text, text, text) to authenticated;
