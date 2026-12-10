-- Los tags (cobrados como cuota o como ingreso) cuentan en el fondo de reserva; el fondo extraordinario vuelve a llamarse «Cuota extraordinaria»
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.estado_fondos'::regproc);
  n := replace(d, 'when c.concepto ~* ''^tag'' then ''extraordinario''', 'when c.concepto ~* ''^tag'' then ''reserva''');
  if n = d then raise exception 'estado_fondos: no encontré la regla de tags en cuotas'; end if;
  d := n;
  n := replace(d, 'when v.tipo = ''tag'' then ''extraordinario''', 'when v.tipo = ''tag'' then ''reserva''');
  if n = d then raise exception 'estado_fondos: no encontré la regla de tags en ingresos'; end if;
  n := replace(n, '-- Las multas se cobran para el fondo de reserva; los tags, para Proyectos (fondo extraordinario)', '-- Las multas y los tags se cobran para el fondo de reserva');
  execute n;
end $$;
