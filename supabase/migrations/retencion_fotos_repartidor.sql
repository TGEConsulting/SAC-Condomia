-- Retención de fotos: borrar también las de repartidores y las que se quedaron sin registro.
--
-- El aviso de privacidad dice que las fotos de INE y de placas se conservan 90 días. La limpieza diaria (api/cron/retencion) borraba las
-- de visitas, pero no las de repartidores (paquetes.foto_ine y foto_placa): a los 90 días se borraba el registro y la foto se quedaba.
-- Tampoco borraba las que se tomaron y nunca se ligaron a un registro, o cuyo registro ya no existe.
--
-- Al aplicarla no se borra nada. La limpieza diaria empieza a borrar las que cumplan el plazo de politica_retencion, clave 'fotos'.
-- Reescribe tres funciones con la misma firma y los mismos permisos.
-- APLICADA en producción el 27 de diciembre de 2026, antes del aviso que lo promete. No depende de ningún cambio de código.
-- Para deshacer: volver a crear las tres sin las líneas marcadas «Repartidor» y «Sin registro».

set local lock_timeout = '5s';

create or replace function public.retencion_fotos_vencidas() returns table (ruta text)
language sql stable security definer set search_path to '' as $$
  with plazo as (select dias from public.politica_retencion where clave = 'fotos' and activa)
  select distinct x.ruta from (
    select i.foto_url as ruta from public.incidencias i, plazo where i.creado_en < now() - make_interval(days => plazo.dias)
    union all select i.evidencia_foto from public.incidencias i, plazo where i.creado_en < now() - make_interval(days => plazo.dias)
    union all select q.foto_url from public.paquetes q, plazo where q.creado_en < now() - make_interval(days => plazo.dias)
    union all select unnest(r.fotos) from public.rondas r, plazo where r.iniciada_en < now() - make_interval(days => plazo.dias)
    union all select r.firma from public.rondas r, plazo where r.iniciada_en < now() - make_interval(days => plazo.dias)
    union all select v.foto_placa from public.visitas v, plazo where v.creado_en < now() - make_interval(days => plazo.dias)
    union all select v.foto_ine from public.visitas v, plazo where v.creado_en < now() - make_interval(days => plazo.dias)
    -- Repartidor: se cuenta desde que se tomó la foto. Una misma foto puede servir a varias casas, y un paquete avisado se registra días
    -- antes de llegar; con la fecha del registro, la foto se borraría antes de tiempo.
    union all select f.ruta from public.paquetes q cross join plazo cross join lateral (values (q.foto_placa), (q.foto_ine)) f(ruta)
      left join storage.objects o on o.bucket_id = 'evidencias' and o.name = f.ruta
      where f.ruta is not null and coalesce(o.created_at, q.llegada_en, q.creado_en) < now() - make_interval(days => plazo.dias)
    -- Sin registro: se cuenta desde que se subió la foto
    union all select o.name from storage.objects o, plazo
      where o.bucket_id = 'evidencias' and (storage.foldername(o.name))[2] in ('identificaciones', 'placas')
        and o.created_at < now() - make_interval(days => plazo.dias)
        and not exists (select 1 from public.visitas v where o.name in (v.foto_ine, v.foto_placa))
        and not exists (select 1 from public.paquetes q where o.name in (q.foto_ine, q.foto_placa))
  ) x where x.ruta is not null
$$;

create or replace function public.retencion_fotos_marcar(p_rutas text[]) returns integer
language plpgsql security definer set search_path to '' as $$
declare n int := 0; c int;
begin
  update public.incidencias set foto_url = null where foto_url = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.incidencias set evidencia_foto = null where evidencia_foto = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.paquetes set foto_url = null where foto_url = any (p_rutas); get diagnostics c = row_count; n := n + c;
  -- Repartidor
  update public.paquetes set foto_placa = null where foto_placa = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.paquetes set foto_ine = null where foto_ine = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.rondas set fotos = (select coalesce(array_agg(f), '{}') from unnest(fotos) f where f <> all (p_rutas)) where fotos && p_rutas; get diagnostics c = row_count; n := n + c;
  update public.rondas set firma = null where firma = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.visitas set foto_placa = null where foto_placa = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.visitas set foto_ine = null where foto_ine = any (p_rutas); get diagnostics c = row_count; n := n + c;
  update public.politica_retencion set ultima_ejecucion = now(), ultima_cantidad = n where clave = 'fotos';
  return n;
end $$;

create or replace function public.retencion_aplicar_filas() returns table (clave text, borrados integer)
language plpgsql security definer set search_path to '' as $$
declare p record; n int; t int;
begin
  for p in select * from public.politica_retencion where activa and politica_retencion.clave <> 'fotos' loop
    n := 0;
    if p.clave = 'bitacoras' then
      delete from public.visitas where creado_en < now() - make_interval(days => p.dias); get diagnostics t = row_count; n := n + t;
      -- Repartidor: el registro espera a que se borren sus fotos
      delete from public.paquetes where creado_en < now() - make_interval(days => p.dias) and foto_url is null and foto_placa is null and foto_ine is null; get diagnostics t = row_count; n := n + t;
      delete from public.rondas where iniciada_en < now() - make_interval(days => p.dias) and cardinality(fotos) = 0 and firma is null; get diagnostics t = row_count; n := n + t;
      delete from public.alertas_sos where creado_en < now() - make_interval(days => p.dias); get diagnostics t = row_count; n := n + t;
    elsif p.clave = 'recordatorios' then
      delete from public.cobranza_recordatorios where generado_en < now() - make_interval(days => p.dias); get diagnostics t = row_count; n := n + t;
    elsif p.clave = 'demos' then
      delete from public.solicitudes_demo where creado_en < now() - make_interval(days => p.dias); get diagnostics t = row_count; n := n + t;
    end if;
    update public.politica_retencion set ultima_ejecucion = now(), ultima_cantidad = n where politica_retencion.clave = p.clave;
    clave := p.clave; borrados := n; return next;
  end loop;
end $$;

-- «create or replace» conserva los permisos; se repiten para que un entorno nuevo quede igual.
revoke all on function public.retencion_fotos_vencidas(), public.retencion_fotos_marcar(text[]), public.retencion_aplicar_filas() from public, anon, authenticated;
grant execute on function public.retencion_fotos_vencidas(), public.retencion_fotos_marcar(text[]), public.retencion_aplicar_filas() to service_role;
