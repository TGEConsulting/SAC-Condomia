-- Interfón: la casa llama a la caseta.
-- Hasta 30 minutos después de una llamada de la caseta que nadie contestó, o en la que la casa dijo que no, cualquiera de esa casa
-- puede llamar a la caseta, hablar con el vigilante y autorizar ahí. Fuera de esos 30 minutos se usan los mensajes.
-- Solo donde está encendida la voz del interfón, y nunca para las casas bloqueadas por adeudo.
-- Llamar no autoriza: decide el botón, y solo mientras dura la llamada que contestó la caseta. Si la casa ya había dicho que no, ese
-- primer «no» se conserva con su hora y su cuenta. No se graba la conversación ni se usa ningún teléfono.
--
-- Aplicar DESPUÉS de interfon_sin_llamar_adeudo.sql y ANTES de publicar el código. Solo agrega: una tabla, dos columnas opcionales, funciones
-- nuevas y un disparador. No reemplaza ninguna función ni cambia datos. El código anterior sigue funcionando igual.
--
-- Para deshacer (con el código ya retirado; se pierde quién dijo que no antes de cambiar, y las llamadas de las casas):
--   drop trigger interfon_no_cruzar on public.interfon_llamadas;
--   drop function public.interfon_llamar_caseta(uuid), public.interfon_caseta_repetir(uuid), public.interfon_caseta_contestar(uuid),
--     public.interfon_caseta_no_atender(uuid, text), public.interfon_devolucion_terminar(uuid), public.interfon_devolucion_responder(uuid, boolean),
--     public.interfon_devolucion_voz(uuid), public.interfon_devoluciones_personas(uuid[]), private.interfon_no_cruzar(),
--     private.interfon_devolucion_avisos(uuid, text, boolean), private.interfon_devolucion_vencer(uuid, text), private.interfon_ventana_casa(),
--     private.interfon_voz_activa(uuid);
--   drop table public.interfon_devoluciones;
--   alter table public.interfon_llamadas drop column no_antes_en, drop column no_antes_por;

-- Si alguna tabla está ocupada, falla en 5 s en lugar de dejar en espera a la caseta.
set lock_timeout = '5s';

-- Cada vez que una casa llama a la caseta por una llamada anterior. Se borra junto con esa llamada (a los mismos días que las bitácoras).
create table public.interfon_devoluciones (
  id uuid primary key default gen_random_uuid(),
  llamada_id uuid not null references public.interfon_llamadas(id) on delete cascade,
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  estado text not null default 'llamando' check (estado in ('llamando', 'contestada', 'sin_respuesta', 'cancelada', 'se_fue', 'ocupada')),
  expira_en timestamptz not null,               -- fin de la espera; al contestar, fin del tiempo para hablar y decidir
  avisado_en timestamptz not null default now(), -- último envío del aviso al equipo de la caseta
  contestada_en timestamptz,
  contestada_por uuid references auth.users(id) on delete set null,
  terminada_en timestamptz,                     -- cuándo colgó la caseta
  respuesta text check (respuesta in ('autorizada', 'no_autorizada')), -- lo que la casa decidió en esta llamada
  creada_por uuid references auth.users(id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint interfon_devoluciones_contestada_check check ((estado = 'contestada') = (contestada_en is not null) and (respuesta is null or contestada_en is not null))
);
-- Una casa no llama dos veces a la vez, aunque toquen el botón dos personas.
create unique index interfon_devoluciones_en_curso_idx on public.interfon_devoluciones (condominio_id, unidad) where estado = 'llamando';
create index interfon_devoluciones_llamada_idx on public.interfon_devoluciones (llamada_id, creado_en desc);
create index interfon_devoluciones_condominio_idx on public.interfon_devoluciones (condominio_id, expira_en desc);

-- La casa cambió un «no» por un «sí»: el primero se queda aquí.
alter table public.interfon_llamadas
  add column no_antes_en timestamptz,
  add column no_antes_por uuid references auth.users(id) on delete set null;
grant select (no_antes_en) on public.interfon_llamadas to authenticated;

alter table public.interfon_devoluciones enable row level security;
revoke all on public.interfon_devoluciones from anon, authenticated;
-- Sin creada_por ni contestada_por: qué cuenta llamó o contestó solo lo ve la administración (interfon_devoluciones_personas).
grant select (id, llamada_id, condominio_id, unidad, estado, expira_en, contestada_en, terminada_en, respuesta, creado_en) on public.interfon_devoluciones to authenticated;
-- Las mismas reglas de lectura que las llamadas.
create policy interfon_devoluciones_sel on public.interfon_devoluciones for select to authenticated using (
  (select private.interfon_activo(interfon_devoluciones.condominio_id))
  and (
    (select private.interfon_ve_casa(interfon_devoluciones.condominio_id, interfon_devoluciones.unidad, interfon_devoluciones.creado_en))
    or (select private.tiene_rol(interfon_devoluciones.condominio_id, array['administrador']::public.rol_tge[]))
    or (select private.es_superadmin())
    or (
      creado_en >= now() - interval '7 days'
      and (select private.tiene_rol(interfon_devoluciones.condominio_id, array['vigilante']::public.rol_tge[]))
    )
  )
);

-- ---------------------------------------------------------------------------------------------------------
-- Funciones internas
-- ---------------------------------------------------------------------------------------------------------

-- Cuánto tiempo después de que dejó de sonar la llamada de la caseta puede llamar la casa.
create function private.interfon_ventana_casa() returns interval
language sql immutable set search_path to '' as $$ select interval '30 minutes' $$;

create function private.interfon_voz_activa(cid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.interfon_activo(cid) and exists (select 1 from public.condominios c where c.id = cid and c.modulos ->> 'interfon_voz' = 'true')
$$;

-- El aviso de la caseta cambia de título en qué quedó la llamada, sin crear otro.
create function private.interfon_devolucion_avisos(p_devolucion uuid, p_titulo text, p_leido boolean) returns void
language sql security definer set search_path to '' as $$
  update public.notificaciones n
  set titulo = p_titulo, cuerpo = replace(n.cuerpo, ' Toca para contestar.', ''), leida_en = case when p_leido then coalesce(n.leida_en, now()) else n.leida_en end,
      push_enviado_en = coalesce(n.push_enviado_en, now())
  from public.interfon_devoluciones d
  where d.id = p_devolucion and n.condominio_id = d.condominio_id and n.creado_en >= d.creado_en
    and n.url = '/vigilante/interfon/llamada/' || d.llamada_id || '?casa=' || d.id
$$;

create function private.interfon_devolucion_vencer(p_condominio uuid, p_unidad text) returns void
language plpgsql security definer set search_path to '' as $$
declare x uuid;
begin
  for x in
    update public.interfon_devoluciones set estado = 'sin_respuesta'
    where estado = 'llamando' and expira_en <= now() and condominio_id = p_condominio and unidad = p_unidad returning id
  loop
    perform private.interfon_devolucion_avisos(x, 'Llamada perdida de la casa ' || p_unidad, false);
  end loop;
end $$;

-- Mientras una casa llama a la caseta, la caseta no le llama: se cruzarían y ninguna de las dos podría contestar.
create function private.interfon_no_cruzar() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from public.interfon_devoluciones d
    where d.condominio_id = new.condominio_id and d.unidad = new.unidad and d.estado = 'llamando' and d.expira_en > now()) then
    raise exception 'La casa % te está llamando en este momento: contéstale.', new.unidad using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger interfon_no_cruzar before insert or update of estado on public.interfon_llamadas
  for each row when (new.estado = 'llamando') execute function private.interfon_no_cruzar();

-- ---------------------------------------------------------------------------------------------------------
-- La casa
-- ---------------------------------------------------------------------------------------------------------

create function public.interfon_llamar_caseta(p_llamada uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare l public.interfon_llamadas; nueva uuid;
begin
  select * into l from public.interfon_llamadas where id = p_llamada for update;
  if not found or not private.interfon_ve_casa(l.condominio_id, l.unidad, l.creado_en) then raise exception 'Sin permiso'; end if;
  if not private.interfon_voz_activa(l.condominio_id) then raise exception 'Hablar con la caseta no está activo en este condominio. Escríbele un mensaje.' using errcode = 'P0001'; end if;
  if l.estado = 'autorizada' then raise exception 'Tu casa ya autorizó esta entrada.' using errcode = 'P0001'; end if;
  if l.estado = 'cancelada' then raise exception 'La caseta canceló esa llamada. Si necesitas algo, escríbele un mensaje.' using errcode = 'P0001'; end if;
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

-- Vuelve a mandar el aviso dentro de la misma espera, por si el equipo de la caseta lo durmió. Lo pide sola la pantalla de la casa.
create function public.interfon_caseta_repetir(p_devolucion uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare d public.interfon_devoluciones;
begin
  select * into d from public.interfon_devoluciones where id = p_devolucion for update;
  if not found or not (select private.es_residente_de_unidad(d.condominio_id, d.unidad)) then raise exception 'Sin permiso'; end if;
  if d.estado <> 'llamando' or d.expira_en <= now() or d.avisado_en > now() - interval '10 seconds' then return; end if;
  update public.interfon_devoluciones set avisado_en = now() where id = d.id;
  update public.notificaciones n set push_enviado_en = null
  where n.condominio_id = d.condominio_id and n.creado_en >= d.creado_en and n.leida_en is null
    and n.url = '/vigilante/interfon/llamada/' || d.llamada_id || '?casa=' || d.id;
end $$;

-- Autoriza (o no) durante la llamada que contestó la caseta. Es la única forma de cambiar un «no» ya dado; un «sí» no se cambia.
create function public.interfon_devolucion_responder(p_devolucion uuid, p_autoriza boolean) returns jsonb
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
  if l.estado = 'cancelada' then return jsonb_build_object('resultado', 'cancelada', 'estado', l.estado); end if;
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

-- ---------------------------------------------------------------------------------------------------------
-- La caseta
-- ---------------------------------------------------------------------------------------------------------

-- Contesta: el primer equipo de la caseta que contesta habla, y los demás dejan de sonar.
create function public.interfon_caseta_contestar(p_devolucion uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare d public.interfon_devoluciones; yo uuid := (select auth.uid());
begin
  select * into d from public.interfon_devoluciones where id = p_devolucion for update;
  if not found or not (select private.tiene_rol(d.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_voz_activa(d.condominio_id) then raise exception 'Hablar no está activo en este condominio.' using errcode = 'P0001'; end if;
  if d.estado = 'contestada' then return case when d.contestada_por = yo and d.terminada_en is null and d.expira_en > now() then 'ok' else 'ya_contestada' end; end if;
  if d.estado <> 'llamando' then return d.estado; end if;
  if d.expira_en <= now() then
    perform private.interfon_devolucion_vencer(d.condominio_id, d.unidad);
    return 'sin_respuesta';
  end if;
  update public.interfon_devoluciones set estado = 'contestada', contestada_en = now(), contestada_por = yo, expira_en = now() + private.interfon_charla() where id = d.id;
  perform private.interfon_devolucion_avisos(d.id, 'Ya se contestó a la casa ' || d.unidad, true);
  return 'ok';
end $$;

-- Responder sin hablar: la persona ya no está en la caseta, o el vigilante no puede contestar ahora.
create function public.interfon_caseta_no_atender(p_devolucion uuid, p_motivo text) returns void
language plpgsql security definer set search_path to '' as $$
declare d public.interfon_devoluciones;
begin
  select * into d from public.interfon_devoluciones where id = p_devolucion for update;
  if not found or not (select private.tiene_rol(d.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p_motivo is null or p_motivo not in ('se_fue', 'ocupada') then raise exception 'Elige una respuesta.' using errcode = 'P0001'; end if;
  if d.estado <> 'llamando' then return; end if;
  update public.interfon_devoluciones set estado = p_motivo where id = d.id;
  perform private.interfon_devolucion_avisos(d.id, case when p_motivo = 'se_fue' then 'Avisaste a la casa ' || d.unidad || ' que ya se fue' else 'Llamada sin atender de la casa ' || d.unidad end, p_motivo = 'se_fue');
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Los dos lados
-- ---------------------------------------------------------------------------------------------------------

-- Quien llamó la cancela mientras suena; quien contestó en la caseta cuelga. Si el tiempo de espera ya se acabó, queda «sin respuesta»:
-- lo pide la pantalla al llegar a cero, y manda el reloj de la base. Al colgar la caseta, la casa todavía puede decidir hasta que
-- termine su tiempo: lo normal es colgar y después tocar el botón.
create function public.interfon_devolucion_terminar(p_devolucion uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare d public.interfon_devoluciones; yo uuid := (select auth.uid());
begin
  select * into d from public.interfon_devoluciones where id = p_devolucion for update;
  if not found or not ((select private.es_residente_de_unidad(d.condominio_id, d.unidad)) or (select private.tiene_rol(d.condominio_id, array['vigilante']::public.rol_tge[]))) then
    raise exception 'Sin permiso';
  end if;
  if d.estado = 'llamando' and d.expira_en <= now() then
    perform private.interfon_devolucion_vencer(d.condominio_id, d.unidad);
  elsif d.estado = 'llamando' and d.creada_por = yo then
    update public.interfon_devoluciones set estado = 'cancelada' where id = d.id;
    perform private.interfon_devolucion_avisos(d.id, 'Llamada perdida de la casa ' || d.unidad, false);
  elsif d.estado = 'contestada' and d.contestada_por = yo and d.terminada_en is null then
    update public.interfon_devoluciones set terminada_en = now() where id = d.id;
  end if;
end $$;

-- De qué lados puede hablar quien pregunta, y cuántos segundos quedan. Solo quien llamó y quien contestó; sin renglón, nadie más.
-- Son dos lados si la misma cuenta es vigilante y vive en la casa: el servidor elige por el perfil que usa ese equipo.
create function public.interfon_devolucion_voz(p_devolucion uuid) returns table (condominio uuid, lados text[], segundos int)
language sql stable security definer set search_path to '' as $$
  select d.condominio_id, v.lados, ceil(extract(epoch from d.expira_en - now()))::int
  from public.interfon_devoluciones d
  cross join lateral (select array_remove(array[
    case when d.creada_por = (select auth.uid()) and private.es_residente_de_unidad(d.condominio_id, d.unidad) then 'casa' end,
    case when d.contestada_por = (select auth.uid()) and private.tiene_rol(d.condominio_id, array['vigilante']::public.rol_tge[]) then 'caseta' end
  ], null) as lados) v
  where d.id = p_devolucion and d.estado = 'contestada' and d.terminada_en is null and d.expira_en > now()
    and cardinality(v.lados) > 0 and private.interfon_voz_activa(d.condominio_id)
$$;

-- Nombres de quien llamó, de quien contestó en la caseta y de quien había dicho que no. Solo para la administración del condominio.
create function public.interfon_devoluciones_personas(p_llamadas uuid[]) returns table (id uuid, llamo text, contesto text, nego text)
language sql stable security definer set search_path to '' as $$
  select d.id, a.nombre, b.nombre, c.nombre
  from public.interfon_devoluciones d
  join public.interfon_llamadas l on l.id = d.llamada_id
  left join public.perfiles a on a.id = d.creada_por
  left join public.perfiles b on b.id = d.contestada_por
  left join public.perfiles c on c.id = l.no_antes_por
  where d.llamada_id = any (p_llamadas[1:200])
    and (select private.tiene_rol(d.condominio_id, array['administrador']::public.rol_tge[]))
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Quién puede ejecutar cada función
-- ---------------------------------------------------------------------------------------------------------

revoke all on function private.interfon_ventana_casa(), private.interfon_voz_activa(uuid), private.interfon_devolucion_avisos(uuid, text, boolean),
  private.interfon_devolucion_vencer(uuid, text), private.interfon_no_cruzar() from public, anon, authenticated;
revoke all on function public.interfon_llamar_caseta(uuid), public.interfon_caseta_repetir(uuid), public.interfon_caseta_contestar(uuid),
  public.interfon_caseta_no_atender(uuid, text), public.interfon_devolucion_terminar(uuid), public.interfon_devolucion_responder(uuid, boolean),
  public.interfon_devolucion_voz(uuid), public.interfon_devoluciones_personas(uuid[]) from public, anon;
grant execute on function public.interfon_llamar_caseta(uuid), public.interfon_caseta_repetir(uuid), public.interfon_caseta_contestar(uuid),
  public.interfon_caseta_no_atender(uuid, text), public.interfon_devolucion_terminar(uuid), public.interfon_devolucion_responder(uuid, boolean),
  public.interfon_devolucion_voz(uuid), public.interfon_devoluciones_personas(uuid[]) to authenticated;
