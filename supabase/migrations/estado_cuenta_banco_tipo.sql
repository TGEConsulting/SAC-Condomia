-- Estado de cuenta bancario: agrega la columna «clase» con el tipo de ingreso o egreso de cada movimiento.
drop function if exists public.estado_cuenta_banco(uuid, uuid, date);
create function public.estado_cuenta_banco(p_condominio uuid, p_cuenta uuid, p_mes date)
 returns table(fecha date, orden timestamptz, tipo text, clase text, concepto text, detalle text, referencia text, ingreso numeric, egreso numeric)
 language plpgsql stable security definer set search_path to ''
as $function$
declare ini date := date_trunc('month', p_mes)::date; fin date := (date_trunc('month', p_mes) + interval '1 month')::date;
  v_saldo numeric := 0; v_desde date := date '1900-01-01';
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  if p_cuenta is not null then
    select c.saldo_inicial, c.fecha_saldo into v_saldo, v_desde from public.cuentas c where c.id = p_cuenta and c.condominio_id = p_condominio;
    if not found then raise exception 'Cuenta no encontrada'; end if;
  end if;
  return query
  with mov as (
    select a.fecha, a.creado_en as orden, 'pago'::text as tipo,
      case when exists (select 1 from public.reservaciones r where r.cuota_id = c.id) then 'Reservación de áreas comunes'
           when c.incidencia_id is not null or c.concepto ~* '^multa' then 'Multa'
           when c.concepto ~* '^tag' then 'Tag'
           when c.tipo = 'ordinaria' then 'Cuota ordinaria' when c.tipo = 'fondo_reserva' then 'Fondo de reserva'
           when c.tipo = 'extraordinaria' then 'Cuota extraordinaria' else 'Otros cargos' end as clase,
      'Pago casa ' || coalesce(c.unidad, '?') as concepto,
      concat_ws(' · ', c.concepto, case a.metodo when 'efectivo' then 'Efectivo' when 'transferencia' then 'Transferencia' when 'cheque' then 'Cheque' when 'tarjeta' then 'Tarjeta' when 'en_linea' then 'En línea' else a.metodo end, nullif(a.nota, '')) as detalle,
      concat_ws(' · ', a.folio, nullif(a.referencia, '')) as referencia, a.monto as ingreso, 0::numeric as egreso, a.cuenta_id
    from public.abonos a left join public.cuotas c on c.id = a.cuota_id
    where a.condominio_id = p_condominio and not a.sin_ingreso
    union all
    select v.fecha, v.creado_en, 'ingreso',
      case when v.tipo = 'otro' and v.concepto ~* '^saldo a favor' then 'Saldo a favor (pago adelantado)'
        else case v.tipo when 'mantenimiento' then 'Cuota ordinaria' when 'fondo_reserva' then 'Fondo de reserva' when 'extraordinario' then 'Cuota extraordinaria'
        when 'reservacion_palapa' then 'Reservación de áreas comunes' when 'pago_no_identificado' then 'Pago no identificado' when 'cheque_devuelto' then 'Cheque devuelto'
        when 'multa' then 'Multa' when 'tag' then 'Tag' when 'prestamo' then 'Préstamo' when 'pago_proveedor_devuelto' then 'Pago a proveedor devuelto' else 'Otro ingreso' end end,
      v.concepto, null, null, v.monto, 0, v.cuenta_id
    from public.ingresos_varios v where v.condominio_id = p_condominio
    union all
    select d.fecha, d.creado_en, 'devolucion', 'Devolución', 'Devolución casa ' || coalesce(d.unidad, '?'), d.concepto, d.referencia, 0, d.monto, d.cuenta_id
    from public.devoluciones d where d.condominio_id = p_condominio
    union all
    select coalesce(g.pagado_en, g.fecha), g.creado_en, 'gasto',
      case k.tipo when 'fijo' then 'Gasto fijo' when 'variable' then 'Gasto variable' when 'otro' then 'Otro egreso' else 'Gasto sin categoría' end,
      coalesce(nullif(g.proveedor, ''), g.concepto),
      concat_ws(' · ', case when nullif(g.proveedor, '') is not null then g.concepto end, k.nombre), g.referencia, 0, g.monto, g.cuenta_id
    from public.gastos g left join public.categorias_gasto k on k.id = g.categoria_id
    where g.condominio_id = p_condominio and g.estado = 'aprobado'
    union all
    select t.fecha, t.creado_en, 'traspaso', 'Traspaso entre cuentas', 'Traspaso a ' || coalesce(o.nombre, 'otra cuenta'), t.concepto, null, 0, t.monto, t.cuenta_origen
    from public.traspasos t left join public.cuentas o on o.id = t.cuenta_destino where t.condominio_id = p_condominio
    union all
    select t.fecha, t.creado_en, 'traspaso', 'Traspaso entre cuentas', 'Traspaso de ' || coalesce(o.nombre, 'otra cuenta'), t.concepto, null, t.monto, 0, t.cuenta_destino
    from public.traspasos t left join public.cuentas o on o.id = t.cuenta_origen where t.condominio_id = p_condominio
  ), mia as (
    select * from mov m where m.cuenta_id is not distinct from p_cuenta and m.fecha >= v_desde
  )
  select ini, null::timestamptz, 'saldo_inicial', null::text, 'Saldo inicial', null::text, null::text,
    v_saldo + coalesce((select sum(x.ingreso - x.egreso) from mia x where x.fecha < ini), 0), 0::numeric
  union all
  select m.fecha, m.orden, m.tipo, m.clase, m.concepto, nullif(m.detalle, ''), nullif(m.referencia, ''), m.ingreso, m.egreso
  from mia m where m.fecha >= ini and m.fecha < fin;
end $function$;

revoke all on function public.estado_cuenta_banco(uuid, uuid, date) from public, anon;
grant execute on function public.estado_cuenta_banco(uuid, uuid, date) to authenticated;
