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

-- Los ingresos de tipo multa sin fondo elegido entran al fondo de cuota extraordinaria
do $$
begin
  execute replace(pg_get_functiondef('public.estado_fondos'::regproc), 'when v.tipo = ''extraordinario'' then ''extraordinario''', 'when v.tipo in (''extraordinario'', ''multa'') then ''extraordinario''');
end $$;

-- Nuevo tipo de ingreso: Tags. Todos los tags (cobrados como cuota o como ingreso) van a Proyectos (fondo extraordinario)
alter table public.ingresos_varios drop constraint ingresos_varios_tipo_check;
alter table public.ingresos_varios add constraint ingresos_varios_tipo_check check (tipo = any (array['pago_no_identificado','cheque_devuelto','prestamo','pago_proveedor_devuelto','mantenimiento','fondo_reserva','extraordinario','multa','tag','otro']));
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.estado_fondos'::regproc);
  n := replace(d, 'c.concepto ~* ''^(multa|tag)'' then ''reserva''', 'c.concepto ~* ''^multa'' then ''reserva'' when c.concepto ~* ''^tag'' then ''extraordinario''');
  n := replace(n, 'when v.tipo = ''fondo_reserva'' then ''reserva'' when v.fecha', 'when v.tipo = ''fondo_reserva'' then ''reserva'' when v.tipo = ''tag'' then ''extraordinario'' when v.fecha');
  n := replace(n, 'when ''multa'' then ''Multas''', 'when ''multa'' then ''Multas'' when ''tag'' then ''Tags''');
  n := replace(n, '-- Los tags y las multas se cobran para el fondo de reserva', '-- Las multas se cobran para el fondo de reserva; los tags, para Proyectos (fondo extraordinario)');
  execute n;
  d := pg_get_functiondef('public.reporte_movimientos'::regproc);
  execute replace(d, 'when ''multa'' then ''Multas''', 'when ''multa'' then ''Multas'' when ''tag'' then ''Tags''');
end $$;
-- Los dos ingresos de tags capturados como cuota extraordinaria (20 y 22/11/2026) pasan al tipo Tags
update public.ingresos_varios set tipo = 'tag' where condominio_id = '854207ee-ecb2-439e-898a-37617979ec7c' and tipo = 'extraordinario' and concepto ~* 'tag';

-- Tabla de Finanzas: los cobros de multas y tags (como cuota) aparecen en sus propios conceptos
do $$
declare d text;
begin
  d := pg_get_functiondef('public.reporte_movimientos'::regproc);
  d := replace(d, 'case c.tipo when ''ordinaria'' then ''Mantenimiento''', 'case when c.incidencia_id is not null or c.concepto ~* ''^multa'' then ''Multas'' when c.concepto ~* ''^tag'' then ''Tags'' else case c.tipo when ''ordinaria'' then ''Mantenimiento''');
  d := replace(d, 'when ''extraordinaria'' then ''Extraordinarios'' else ''Otros ingresos'' end,', 'when ''extraordinaria'' then ''Extraordinarios'' else ''Otros ingresos'' end end,');
  execute d;
end $$;
