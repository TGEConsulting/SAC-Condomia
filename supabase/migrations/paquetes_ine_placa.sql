-- Paquetería: la caseta registra la placa del repartidor y las fotos de su INE y de la placa, igual que en las visitas sin QR.
alter table public.paquetes add column if not exists placa text, add column if not exists foto_placa text, add column if not exists foto_ine text;

drop function if exists public.registrar_paquete_caseta(uuid, text[], text, text, text);
create or replace function public.registrar_paquete_caseta(p_condominio uuid, p_unidades text[], p_mensajeria text, p_guia text, p_nota text, p_placa text default null, p_foto_placa text default null, p_foto_ine text default null)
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
    insert into public.paquetes (condominio_id, residente_id, unidad, mensajeria, guia, modo, estado, llegada_en, registrado_por, origen, lote, nota, placa, foto_placa, foto_ine)
    values (p_condominio, primero, u, nullif(trim(p_mensajeria), ''), nullif(trim(p_guia), ''), 'vigilancia', 'recibido', now(), (select auth.uid()), 'caseta', lote, nullif(trim(p_nota), ''), nullif(trim(p_placa), ''), nullif(p_foto_placa, ''), nullif(p_foto_ine, ''));
    n := 0;
    for r in select * from private.residentes_de_unidad(p_condominio, u) loop
      perform private.notificar_usuario(r, p_condominio, 'Llegó un paquete para tu unidad',
        'Unidad ' || u || ': ' || coalesce(nullif(trim(p_mensajeria), ''), 'paquete') || ' en vigilancia' || case when nullif(trim(p_nota), '') is not null then ' · ' || trim(p_nota) else '' end, '/residente/visitas');
      n := n + 1;
    end loop;
    avisados := avisados + n;
    if n = 0 then sin := sin || u; end if;
  end loop;
  return jsonb_build_object('unidades', cardinality(p_unidades), 'avisados', avisados, 'sin_residente', to_jsonb(sin));
end $function$;

drop function if exists public.paquete_llegada(uuid, text[]);
create or replace function public.paquete_llegada(p_paquete uuid, p_extra text[] default '{}'::text[], p_placa text default null, p_foto_placa text default null, p_foto_ine text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare p public.paquetes; r uuid; avisados int := 0; extra jsonb := '{}'::jsonb;
begin
  select * into p from public.paquetes where id = p_paquete for update;
  if not found then raise exception 'Paquete no encontrado'; end if;
  if not (select private.tiene_rol(p.condominio_id, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p.estado <> 'esperado' then raise exception 'Este paquete ya fue registrado.'; end if;
  update public.paquetes set estado = 'recibido', llegada_en = now(), registrado_por = (select auth.uid()),
    placa = nullif(trim(p_placa), ''), foto_placa = nullif(p_foto_placa, ''), foto_ine = nullif(p_foto_ine, '') where id = p.id;
  for r in select * from private.residentes_de_unidad(p.condominio_id, p.unidad) union select p.residente_id where p.residente_id is not null loop
    perform private.notificar_usuario(r, p.condominio_id, 'Llegó tu paquete', coalesce(p.mensajeria, 'Paquete') || ' en vigilancia (unidad ' || coalesce(p.unidad, '?') || ').', '/residente/visitas');
    avisados := avisados + 1;
  end loop;
  if p_extra is not null and cardinality(p_extra) > 0 then
    extra := public.registrar_paquete_caseta(p.condominio_id, array(select e from unnest(p_extra) e where e <> coalesce(p.unidad, '')), p.mensajeria, p.guia, 'Mismo envío que la unidad ' || coalesce(p.unidad, '?'), p_placa, p_foto_placa, p_foto_ine);
  end if;
  return jsonb_build_object('avisados', avisados, 'extra', extra);
end $function$;

revoke all on function public.registrar_paquete_caseta(uuid, text[], text, text, text, text, text, text) from public, anon;
revoke all on function public.paquete_llegada(uuid, text[], text, text, text) from public, anon;
grant execute on function public.registrar_paquete_caseta(uuid, text[], text, text, text, text, text, text) to authenticated, service_role;
grant execute on function public.paquete_llegada(uuid, text[], text, text, text) to authenticated, service_role;

-- Fotos del repartidor: la de la placa la ve quien puede ver el paquete; la de la INE, solo el administrador.
drop policy if exists evidencias_sel_paquetes_repartidor on storage.objects;
create policy evidencias_sel_paquetes_repartidor on storage.objects for select to authenticated using (
  bucket_id = 'evidencias' and (
    exists (select 1 from public.paquetes p where p.foto_placa = objects.name)
    or exists (select 1 from public.paquetes p where p.foto_ine = objects.name and (select private.tiene_rol(p.condominio_id, array['administrador']::public.rol_tge[])))
  )
);
