-- Nuevo tipo de ingreso: Multas (aplicado en producción el 9/12/2026)
alter table public.ingresos_varios drop constraint ingresos_varios_tipo_check;
alter table public.ingresos_varios add constraint ingresos_varios_tipo_check check (tipo = any (array['pago_no_identificado','cheque_devuelto','prestamo','pago_proveedor_devuelto','mantenimiento','fondo_reserva','extraordinario','multa','otro']));
-- Las etiquetas de los reportes (estado_fondos y reporte_movimientos) muestran 'multa' como «Multas»
do $$
declare f record;
begin
  for f in select oid from pg_proc where proname in ('estado_fondos','reporte_movimientos') and pronamespace='public'::regnamespace loop
    execute replace(pg_get_functiondef(f.oid), 'when ''cheque_devuelto'' then ''Cheque devuelto''', 'when ''cheque_devuelto'' then ''Cheque devuelto'' when ''multa'' then ''Multas''');
  end loop;
end $$;
