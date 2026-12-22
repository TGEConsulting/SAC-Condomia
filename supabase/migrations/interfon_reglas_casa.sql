-- Interfón de caseta: cada casa deja su regla para cuando nadie conteste, por tipo de llegada (visita, entrega, servicio).
-- Si la casa no elige, no se deja pasar. La regla del condominio (interfon_config.sin_respuesta) ya no decide por ninguna casa.
-- Ninguna regla convierte una llamada sin respuesta en autorizada.
--
-- Aplicar DESPUÉS de interfon_caseta.sql y ANTES de publicar el código. Solo agrega una tabla y funciones, y reemplaza
-- private.interfon_diario para limpiar también esta tabla. El código anterior sigue funcionando igual con esto aplicado.
--
-- La columna interfon_config.sin_respuesta y public.interfon_guardar_regla se quedan, sin uso, para poder regresar el código.
-- Cuando el código nuevo lleve un tiempo publicado, se retiran en otra migración:
--   drop function public.interfon_guardar_regla(uuid, text);
--   drop table public.interfon_config;
--
-- Para deshacer (con el código ya retirado):
--   drop function public.interfon_guardar_regla_casa(uuid, text, text, text), public.interfon_reglas_de_casa(uuid, text),
--     public.interfon_reglas_de_casas(uuid), public.interfon_regla_de_llamada(uuid), private.interfon_regla_casa(uuid, text, text);
--   y volver a crear private.interfon_diario() como está en interfon_caseta.sql; después, drop table public.interfon_reglas_casa.
--   Se pierden las reglas que las casas hayan elegido.

set lock_timeout = '5s';

-- Un renglón por cambio: el último de cada casa y tipo es el que vale, y los demás son el registro de quién lo cambió y cuándo.
create table public.interfon_reglas_casa (
  id bigint generated always as identity primary key,
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  motivo text not null check (motivo in ('visita', 'entrega', 'servicio')),
  regla text not null check (regla in ('no_entra', 'administracion', 'caseta', 'vigilante')),
  puesta_por uuid references auth.users(id) on delete set null,
  creado_en timestamptz not null default now(),
  -- «Recibir en caseta» es solo para entregas: nadie entra.
  constraint interfon_reglas_casa_caseta_check check (regla <> 'caseta' or motivo = 'entrega')
);
create index interfon_reglas_casa_ultima_idx on public.interfon_reglas_casa (condominio_id, unidad, motivo, id desc);
create index interfon_reglas_casa_puesta_por_idx on public.interfon_reglas_casa (puesta_por);

-- La aplicación no lee ni escribe la tabla: todo pasa por las funciones, que entregan a cada quien solo lo suyo.
alter table public.interfon_reglas_casa enable row level security;
revoke all on public.interfon_reglas_casa from anon, authenticated;

-- La regla vigente de una casa, o nada: sin regla no se deja pasar. Deja de valer si quien la puso ya no tiene cuenta activa
-- en esa casa: quien llega a vivir ahí no hereda, sin saberlo, las reglas de quien se fue.
create function private.interfon_regla_casa(p_condominio uuid, p_unidad text, p_motivo text) returns public.interfon_reglas_casa
language sql stable security definer set search_path to '' as $$
  select x.* from public.interfon_reglas_casa x
  where x.id = (select max(u.id) from public.interfon_reglas_casa u where u.condominio_id = p_condominio and u.unidad = p_unidad and u.motivo = p_motivo)
    and exists (select 1 from public.inscripciones i
      where i.user_id = x.puesta_por and i.condominio_id = x.condominio_id and i.unidad = x.unidad and i.rol = 'residente' and i.estado = 'activo')
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Casa
-- ---------------------------------------------------------------------------------------------------------

-- Lo que ve la casa: sus reglas y los últimos cambios. Los cambios, desde que esa persona tiene cuenta en la casa,
-- igual que con las llamadas.
create function public.interfon_reglas_de_casa(p_condominio uuid, p_unidad text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_desde timestamptz;
begin
  select min(i.creado_en) into v_desde from public.inscripciones i
  where i.user_id = (select auth.uid()) and i.condominio_id = p_condominio and i.unidad = p_unidad and i.rol = 'residente' and i.estado = 'activo';
  if v_desde is null then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'reglas', (select jsonb_agg(jsonb_build_object('motivo', m, 'regla', coalesce(r.regla, 'no_entra'), 'por', p.nombre, 'cuando', r.creado_en) order by o)
      from unnest(array['visita', 'entrega', 'servicio']) with ordinality t(m, o)
      left join lateral private.interfon_regla_casa(p_condominio, p_unidad, m) r on true
      left join public.perfiles p on p.id = r.puesta_por),
    'cambios', coalesce((select jsonb_agg(jsonb_build_object('motivo', x.motivo, 'regla', x.regla, 'por', p.nombre, 'cuando', x.creado_en) order by x.id desc)
      from (select * from public.interfon_reglas_casa y where y.condominio_id = p_condominio and y.unidad = p_unidad and y.creado_en >= v_desde order by y.id desc limit 10) x
      left join public.perfiles p on p.id = x.puesta_por), '[]'::jsonb));
end $$;

-- Elige la regla de la casa para un tipo. Avisa a las demás cuentas de la casa.
create function public.interfon_guardar_regla_casa(p_condominio uuid, p_unidad text, p_motivo text, p_regla text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not (select private.es_residente_de_unidad(p_condominio, p_unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_motivo is null or p_motivo not in ('visita', 'entrega', 'servicio') then raise exception 'Elige para qué es la regla.' using errcode = 'P0001'; end if;
  if p_regla is null or p_regla not in ('no_entra', 'administracion', 'caseta', 'vigilante') or (p_regla = 'caseta' and p_motivo <> 'entrega') then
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

-- ---------------------------------------------------------------------------------------------------------
-- Caseta: solo la regla de la casa a la que llamó, para ese tipo de llegada, y solo mientras nadie haya contestado
-- ---------------------------------------------------------------------------------------------------------

create function public.interfon_regla_de_llamada(p_llamada uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare l public.interfon_llamadas; v_regla text; v_bloqueada boolean := false;
begin
  select * into l from public.interfon_llamadas where id = p_llamada;
  if not found or not (select private.tiene_rol(l.condominio_id, array['vigilante']::public.rol_tge[])) or l.creado_en < now() - interval '7 days' then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(l.condominio_id) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if l.estado not in ('llamando', 'sin_respuesta') then return null; end if;
  v_regla := (private.interfon_regla_casa(l.condominio_id, l.unidad, l.motivo)).regla;
  -- El bloqueo por adeudo manda sobre «recibir en caseta»; registrar_paquete_caseta lo vuelve a comprobar.
  if v_regla = 'caseta' then
    select b.por_morosidad or b.por_fondo into v_bloqueada from private.bloqueo_unidad(l.condominio_id, l.unidad) b;
  end if;
  return jsonb_build_object('regla', coalesce(v_regla, 'no_entra'), 'elegida', v_regla is not null, 'bloqueada', coalesce(v_bloqueada, false));
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Administración
-- ---------------------------------------------------------------------------------------------------------

-- Las casas que eligieron su regla, con quién la puso y cuándo.
create function public.interfon_reglas_de_casas(p_condominio uuid) returns table (unidad text, motivo text, regla text, por text, cuando timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  return query
  select r.unidad, r.motivo, r.regla, p.nombre, r.creado_en
  from (select distinct x.unidad, x.motivo from public.interfon_reglas_casa x where x.condominio_id = p_condominio) k
  cross join lateral private.interfon_regla_casa(p_condominio, k.unidad, k.motivo) r
  left join public.perfiles p on p.id = r.puesta_por
  where r.id is not null
  order by lpad(r.unidad, 8, '0'), r.motivo;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Limpieza diaria: igual que antes, más los cambios de reglas viejos. La última regla de cada casa y tipo no se borra.
-- ---------------------------------------------------------------------------------------------------------

create or replace function private.interfon_diario() returns void
language plpgsql security definer set search_path to '' as $$
declare v_dias int := coalesce((select dias from public.politica_retencion where clave = 'bitacoras'), 90);
begin
  perform private.interfon_vencer();
  delete from public.interfon_mensajes where creado_en < now() - make_interval(days => v_dias);
  delete from public.interfon_llamadas where creado_en < now() - make_interval(days => v_dias);
  delete from public.interfon_reglas_casa r where r.creado_en < now() - make_interval(days => v_dias)
    and exists (select 1 from public.interfon_reglas_casa s where s.condominio_id = r.condominio_id and s.unidad = r.unidad and s.motivo = r.motivo and s.id > r.id);
  delete from public.notificaciones where creado_en < now() - make_interval(days => v_dias)
    and (url like '/residente/interfon%' or url like '/vigilante/interfon%');
end $$;

revoke all on function private.interfon_regla_casa(uuid, text, text), private.interfon_diario() from public, anon, authenticated;
revoke all on function public.interfon_reglas_de_casa(uuid, text), public.interfon_guardar_regla_casa(uuid, text, text, text),
  public.interfon_regla_de_llamada(uuid), public.interfon_reglas_de_casas(uuid) from public, anon;
grant execute on function public.interfon_reglas_de_casa(uuid, text), public.interfon_guardar_regla_casa(uuid, text, text, text),
  public.interfon_regla_de_llamada(uuid), public.interfon_reglas_de_casas(uuid) to authenticated;
