-- Regla de las reservaciones de palapa (Edgar, 28/12/2026): el ingreso sale en «Reservación de palapa», el reembolso es un egreso
-- en «Reembolso Reservación» y los dos cuentan en el fondo de cuota extraordinaria, así que la diferencia se queda ahí.
-- Aplica a los lugares cuyo nombre dice «palapa»; los demás siguen como estaban. Requiere ingreso_tipo_reservacion_palapa.sql.
-- No cambia ningún reporte de lo ya registrado: antes de cambiar la regla deja escrito el fondo que hoy tiene cada ingreso.
set local lock_timeout = '5s';

-- 1) Lo ya registrado con el fondo en automático conserva el fondo en el que cuenta hoy (solo la primera vez que se aplica)
update public.ingresos_varios set fondo = 'ordinario' where tipo = 'reservacion_palapa' and fondo is null and proyecto_id is null
  and position('when v.tipo = ''reservacion_palapa''' in pg_get_functiondef('public.estado_fondos'::regproc)) = 0;

-- 2) Las cuotas de palapa que aún no tienen pagos entrarán al fondo de cuota extraordinaria
update public.cuotas q set fondo = 'extraordinario'
  where q.fondo = 'ordinario' and q.monto_pagado = 0 and q.estado not in ('pagada', 'cancelada') and q.proyecto_id is null
    and exists (select 1 from public.reservaciones r where r.cuota_id = q.id and r.area ~* 'palapa');

-- 3) Funciones: se cambia solo el fragmento; si alguno no está tal cual, no se aplica nada
do $mig$
declare c record; d text; n int;
begin
  for c in select * from (values
    -- Al apartar: la cuota nace en su fondo
    (1, 'private.reservaciones_cuota', $a$'extraordinaria', 'ordinario')$a$,
        $b$'extraordinaria', case when new.area ~* 'palapa' then 'extraordinario' else 'ordinario' end)$b$),
    -- Al registrar la devolución: sale del mismo fondo
    (2, 'public.registrar_devolucion_reserva', $a$cuenta_id, referencia, concepto, registrado_por)$a$, $b$cuenta_id, referencia, concepto, registrado_por, fondo)$b$),
    (3, 'public.registrar_devolucion_reserva', $a$' · unidad ' || s.unidad, (select auth.uid()));$a$,
        $b$' · unidad ' || s.unidad, (select auth.uid()), case when r.area ~* 'palapa' then 'extraordinario' else 'ordinario' end);$b$),
    -- Finanzas
    (4, 'public.reporte_movimientos', $a$when c.concepto ~* '^tag' then 'Tags' else case c.tipo$a$,
        $b$when c.concepto ~* '^tag' then 'Tags' when c.concepto ~* 'palapa' and exists (select 1 from public.reservaciones r where r.cuota_id = c.id) then 'Reservación de palapa' else case c.tipo$b$),
    (5, 'public.reporte_movimientos', $a$  where d.condominio_id = p_condominio and extract(year from d.fecha) = p_anio
  group by 4$a$,
        $b$  where d.condominio_id = p_condominio and extract(year from d.fecha) = p_anio and d.concepto !~* 'palapa'
  group by 4
  union all
  -- El reembolso de la palapa es un egreso con su categoría; el de los demás lugares se resta de los ingresos
  select 'gasto', coalesce((select k.tipo from public.categorias_gasto k where k.condominio_id = p_condominio and k.nombre = 'Reembolso Reservación' limit 1), 'otro'),
    'Reembolso Reservación', extract(month from d.fecha)::int, sum(d.monto)
  from public.devoluciones d
  where d.condominio_id = p_condominio and extract(year from d.fecha) = p_anio and d.concepto ~* 'palapa'
  group by 4$b$),
    -- Fondos
    (6, 'public.estado_fondos', $a$where r.cuota_id = c.id) as es_reserva,$a$, $b$where r.cuota_id = c.id) as es_reserva, c.concepto ~* 'palapa' as es_palapa,$b$),
    (7, 'public.estado_fondos', $a$case when ab2.es_reserva then 'Reservación de áreas comunes'$a$,
        $b$case when ab2.es_reserva and ab2.es_palapa then 'Reservación de palapa' when ab2.es_reserva then 'Reservación de áreas comunes'$b$),
    (8, 'public.estado_fondos', $a$when v.tipo = 'tag' then 'reserva' when v.fecha$a$,
        $b$when v.tipo = 'tag' then 'reserva' when v.tipo = 'reservacion_palapa' then 'extraordinario' when v.fecha$b$),
    (9, 'public.estado_fondos', $a$select d.fondo, null::uuid, 'ingreso', 'Reembolsos de áreas comunes', d.fecha, -d.monto from$a$,
        $b$select d.fondo, null::uuid, case when d.concepto ~* 'palapa' then 'gasto' else 'ingreso' end, case when d.concepto ~* 'palapa' then 'Reembolso Reservación' else 'Reembolsos de áreas comunes' end, d.fecha, case when d.concepto ~* 'palapa' then d.monto else -d.monto end from$b$),
    (10, 'public.estado_fondos', $a$when g.proyecto_id is not null then 'extraordinario' when g.fecha$a$,
        $b$when g.proyecto_id is not null then 'extraordinario' when k.nombre = 'Reembolso Reservación' and exists (select 1 from public.areas_reservables ar where ar.condominio_id = p_condominio and ar.nombre ~* 'palapa') then 'extraordinario' when g.fecha$b$),
    -- Resumen del mes (correo) y resumen de condominios: el reembolso de la palapa cuenta como gasto, no como menos cobranza
    (11, 'public.resumen_mensual', $a$from public.devoluciones where condominio_id = p_condominio and fecha >= m and fecha < fin), 0),$a$,
        $b$from public.devoluciones where condominio_id = p_condominio and fecha >= m and fecha < fin and concepto !~* 'palapa'), 0),$b$),
    (12, 'public.resumen_mensual', $a$from public.gastos where condominio_id = p_condominio and estado = 'aprobado' and fecha >= m and fecha < fin), 0),$a$,
        $b$from public.gastos where condominio_id = p_condominio and estado = 'aprobado' and fecha >= m and fecha < fin), 0)
             + coalesce((select sum(monto) from public.devoluciones where condominio_id = p_condominio and fecha >= m and fecha < fin and concepto ~* 'palapa'), 0),$b$),
    (13, 'public.resumen_mensual', $a$select coalesce(c.nombre, 'Sin categoría') nombre, sum(g.monto) monto from public.gastos_desglose g left join public.categorias_gasto c on c.id = g.categoria_id
        where g.condominio_id = p_condominio and g.estado = 'aprobado' and g.fecha >= m and g.fecha < fin group by 1$a$,
        $b$select y.nombre, sum(y.monto) monto from (
          select coalesce(c.nombre, 'Sin categoría') nombre, g.monto from public.gastos_desglose g left join public.categorias_gasto c on c.id = g.categoria_id
          where g.condominio_id = p_condominio and g.estado = 'aprobado' and g.fecha >= m and g.fecha < fin
          union all select 'Reembolso Reservación', d.monto from public.devoluciones d where d.condominio_id = p_condominio and d.fecha >= m and d.fecha < fin and d.concepto ~* 'palapa') y group by 1$b$),
    (14, 'public.resumen_condominios', $a$where d.condominio_id = c.id and d.fecha >= inicio)$a$, $b$where d.condominio_id = c.id and d.fecha >= inicio and d.concepto !~* 'palapa')$b$)
  ) as t(orden, funcion, antes, despues) order by orden loop
    d := pg_get_functiondef(c.funcion::regproc);
    if position(c.despues in d) > 0 then continue; end if; -- ya aplicado
    n := (length(d) - length(replace(d, c.antes, ''))) / length(c.antes);
    if n <> 1 then raise exception '%: el fragmento % aparece % veces', c.funcion, c.orden, n; end if;
    execute replace(d, c.antes, c.despues);
  end loop;
end $mig$;

-- Para regresar: aplicar los mismos cambios de la lista al revés («despues» → «antes»). Los fondos escritos en 1) y 2) pueden quedarse:
-- con la regla anterior, 1) no cambia nada; en 2), devolver a 'ordinario' las cuotas de palapa sin pagos.
