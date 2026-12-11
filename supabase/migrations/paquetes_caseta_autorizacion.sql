-- Entregas / Servicios registradas en caseta: el vigilante indica si el residente la autorizó y el modo de entrega.
-- autorizada: null en las anteriores a este cambio (no se preguntaba); en las de aviso del residente no se usa (origen = 'aviso').

alter table public.paquetes add column if not exists autorizada boolean;

drop function if exists public.registrar_paquete_caseta(uuid, text[], text, text, text, text, text, text, text);

create or replace function public.registrar_paquete_caseta(p_condominio uuid, p_unidades text[], p_mensajeria text, p_guia text, p_nota text, p_placa text default null::text, p_foto_placa text default null::text, p_foto_ine text default null::text, p_repartidor text default null::text, p_autorizada boolean default null, p_modo text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare u text; lote uuid := gen_random_uuid(); r uuid; avisados int := 0; sin text[] := '{}'; n int; primero uuid; bloqueadas text[] := '{}'; b record;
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
    insert into public.paquetes (condominio_id, residente_id, unidad, mensajeria, guia, modo, estado, llegada_en, registrado_por, origen, lote, nota, placa, foto_placa, foto_ine, repartidor, autorizada)
    values (p_condominio, primero, u, nullif(trim(p_mensajeria), ''), nullif(trim(p_guia), ''), coalesce(p_modo, 'vigilancia'), 'recibido', now(), (select auth.uid()), 'caseta', lote, nullif(trim(p_nota), ''), nullif(trim(p_placa), ''), nullif(p_foto_placa, ''), nullif(p_foto_ine, ''), nullif(trim(p_repartidor), ''), p_autorizada);
    n := 0;
    for r in select * from private.residentes_de_unidad(p_condominio, u) loop
      perform private.notificar_usuario(r, p_condominio, 'Llegó una entrega para tu unidad',
        'Unidad ' || u || ': ' || coalesce(nullif(trim(p_mensajeria), ''), 'entrega') || ' en vigilancia' || case when nullif(trim(p_nota), '') is not null then ' · ' || trim(p_nota) else '' end, '/residente/visitas');
      n := n + 1;
    end loop;
    avisados := avisados + n;
    if n = 0 then sin := sin || u; end if;
  end loop;
  return jsonb_build_object('unidades', cardinality(p_unidades), 'avisados', avisados, 'sin_residente', to_jsonb(sin));
end $function$;
revoke all on function public.registrar_paquete_caseta(uuid, text[], text, text, text, text, text, text, text, boolean, text) from public, anon;
grant execute on function public.registrar_paquete_caseta(uuid, text[], text, text, text, text, text, text, text, boolean, text) to authenticated, service_role;
