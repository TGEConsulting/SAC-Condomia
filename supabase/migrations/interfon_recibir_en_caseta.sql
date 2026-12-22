-- Interfón: «Recibirlo en caseta» pasa a ser una opción de cada condominio, apagada mientras nadie la encienda.
-- En los condominios donde el residente baja por su paquete, el vigilante no lo recibe y la opción no debe existir.
--
-- Se enciende en Panel maestro › condominio › «Interfón: recibir paquetes en caseta» (condominios.modulos.recibir_en_caseta).
-- Con la opción apagada, la base no deja elegirla, y una casa que ya la tenía queda como si no hubiera elegido: no se recibe.
-- Su elección no se borra: si el condominio enciende la opción, vuelve a valer, salvo que la casa haya guardado otra.
--
-- Aplicar DESPUÉS de interfon_reglas_casa.sql y ANTES de publicar el código. No cambia tablas ni datos. Mientras el código
-- anterior siga publicado, donde el interfón está encendido la opción se ve, pero al guardarla sale el aviso de que no está disponible.
--
-- Para deshacer: volver a crear private.interfon_regla_casa y public.interfon_guardar_regla_casa como están en
-- interfon_reglas_casa.sql (con «create or replace») y después drop function private.interfon_recibe_en_caseta(uuid).

set lock_timeout = '5s';

-- Apagada si no hay dato, igual que en src/lib/modulos.ts.
create function private.interfon_recibe_en_caseta(cid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.condominios c where c.id = cid and c.modulos ->> 'recibir_en_caseta' = 'true')
$$;
revoke all on function private.interfon_recibe_en_caseta(uuid) from public, anon, authenticated;

-- Igual que antes, y además «recibir en caseta» solo vale donde el condominio la tiene encendida.
create or replace function private.interfon_regla_casa(p_condominio uuid, p_unidad text, p_motivo text) returns public.interfon_reglas_casa
language sql stable security definer set search_path to '' as $$
  select x.* from public.interfon_reglas_casa x
  where x.id = (select max(u.id) from public.interfon_reglas_casa u where u.condominio_id = p_condominio and u.unidad = p_unidad and u.motivo = p_motivo)
    and (x.regla <> 'caseta' or private.interfon_recibe_en_caseta(p_condominio))
    and exists (select 1 from public.inscripciones i
      where i.user_id = x.puesta_por and i.condominio_id = x.condominio_id and i.unidad = x.unidad and i.rol = 'residente' and i.estado = 'activo')
$$;

-- Igual que antes, con dos cambios: no acepta «recibir en caseta» donde está apagada, y guardar «no recibirlo» sobre una
-- elección que ya no vale sí queda escrito, para que no reviva después.
create or replace function public.interfon_guardar_regla_casa(p_condominio uuid, p_unidad text, p_motivo text, p_regla text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_ultima text;
begin
  if not (select private.es_residente_de_unidad(p_condominio, p_unidad)) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  if p_motivo is null or p_motivo not in ('visita', 'entrega', 'servicio') then raise exception 'Elige para qué es la regla.' using errcode = 'P0001'; end if;
  if p_regla is null or p_regla not in ('no_entra', 'administracion', 'caseta', 'vigilante') or (p_regla = 'caseta' and p_motivo <> 'entrega') then
    raise exception 'Elige una opción.' using errcode = 'P0001';
  end if;
  if p_regla = 'caseta' and not private.interfon_recibe_en_caseta(p_condominio) then
    raise exception 'En tu condominio la caseta no recibe paquetes. Elige otra opción.' using errcode = 'P0001';
  end if;
  -- De una en una por casa: dos personas a la vez dejan dos cambios en orden, no uno perdido.
  perform pg_advisory_xact_lock(hashtextextended('interfon_regla|' || p_condominio::text || '|' || p_unidad, 0));
  select r.regla into v_ultima from public.interfon_reglas_casa r
    where r.condominio_id = p_condominio and r.unidad = p_unidad and r.motivo = p_motivo order by r.id desc limit 1;
  if coalesce((private.interfon_regla_casa(p_condominio, p_unidad, p_motivo)).regla, 'no_entra') = p_regla
    and coalesce(v_ultima, 'no_entra') = p_regla then return; end if;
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
