-- Morosidad en tiempo real: de cada mes, la cuota ordinaria facturada contra lo cobrado hoy de esas cuotas.
-- Antes partía de la última foto y solo sumaba pagos con fecha posterior, así que un pago registrado
-- después con fecha anterior a la foto no se veía. La foto sigue sirviendo de base solo para cortes (p_corte).
create or replace function private.morosidad_serie(p_condominio uuid, p_desde date, p_hasta date, p_corte date default null)
 returns table(periodo date, etiqueta text, facturado numeric, cobrado numeric, pendiente numeric, porcentaje numeric)
 language plpgsql stable security definer set search_path to ''
as $function$
declare fb date;
begin
  -- Corte: foto base más reciente (sin recargos) anterior al corte + pagos desde la foto y antes del corte.
  if p_corte is not null then
    select max(f.fecha) into fb from public.morosidad_fotos f
     where f.condominio_id = p_condominio and not f.con_recargos and f.fecha < p_corte;
  end if;
  if fb is null then
    -- Tiempo real: meses históricos = facturado histórico menos lo que hoy sigue pendiente;
    -- meses en el sistema = suma de las cuotas ordinarias y lo cobrado de ellas.
    return query
    with hist as (
      select h.periodo as p, h.etiqueta as e, h.facturado as f,
        h.facturado - coalesce((select sum(greatest(q0.monto - q0.monto_pagado, 0)) from public.cuotas q0 where q0.condominio_id = p_condominio and q0.periodo = h.periodo and q0.tipo = 'ordinaria' and q0.estado <> 'cancelada'), 0) as c
      from public.morosidad_historica h where h.condominio_id = p_condominio and h.periodo >= p_desde and h.periodo <= p_hasta
    ), vivo as (
      select date_trunc('month', coalesce(q.periodo, q.vence))::date as p, null::text as e, sum(q.monto) as f, sum(least(q.monto_pagado, q.monto)) as c
      from public.cuotas q
      where q.condominio_id = p_condominio and q.estado <> 'cancelada' and q.tipo = 'ordinaria' and not q.importada and coalesce(q.periodo, q.vence) >= p_desde
        and date_trunc('month', coalesce(q.periodo, q.vence))::date <= p_hasta
        and not exists (select 1 from public.morosidad_historica h2 where h2.condominio_id = p_condominio and h2.periodo = date_trunc('month', coalesce(q.periodo, q.vence))::date)
      group by 1
    ), todo as (select * from hist union all select * from vivo)
    select t.p, t.e, t.f, t.c, t.f - t.c, round(100 * (t.f - t.c) / nullif(t.f, 0), 1) from todo t order by t.p;
    return;
  end if;

  return query
  with base as (
    select f.periodo as p, f.etiqueta as e, f.facturado as fa, f.cobrado as co
    from public.morosidad_fotos f where f.condominio_id = p_condominio and f.fecha = fb and f.periodo >= p_desde and f.periodo <= p_hasta
  ), pagos as (
    select date_trunc('month', coalesce(q.periodo, q.vence))::date as p,
      sum(greatest(least(q.monto, q.monto_pagado) - least(q.monto, greatest(q.monto_pagado - ab.a, 0)), 0)) as r
    from public.cuotas q
    join (select a.cuota_id, sum(a.monto) as a from public.abonos a where a.condominio_id = p_condominio and not a.sin_ingreso and a.fecha >= fb and a.fecha < p_corte group by a.cuota_id) ab on ab.cuota_id = q.id
    where q.condominio_id = p_condominio and q.tipo = 'ordinaria' and q.estado <> 'cancelada'
    group by 1
  ), de_foto as (
    select b.p, b.e, b.fa as f, least(b.fa, b.co + coalesce(pg.r, 0)) as c from base b left join pagos pg on pg.p = b.p
  ), vivo as (
    select date_trunc('month', coalesce(q.periodo, q.vence))::date as p, null::text as e, sum(q.monto) as f, sum(least(q.monto_pagado, q.monto)) as c
    from public.cuotas q
    where q.condominio_id = p_condominio and q.estado <> 'cancelada' and q.tipo = 'ordinaria' and not q.importada and coalesce(q.periodo, q.vence) >= p_desde
      and date_trunc('month', coalesce(q.periodo, q.vence))::date <= p_hasta
      and not exists (select 1 from public.morosidad_fotos f2 where f2.condominio_id = p_condominio and f2.fecha = fb and f2.periodo = date_trunc('month', coalesce(q.periodo, q.vence))::date)
    group by 1
  ), todo as (select * from de_foto union all select * from vivo)
  select t.p, t.e, t.f, t.c, t.f - t.c, round(100 * (t.f - t.c) / nullif(t.f, 0), 1) from todo t order by t.p;
end $function$;
