-- Nuevo tipo de ingreso: Reservación de palapa.
-- Orden al publicar: 1) esta migración, 2) el código, 3) mover los registros. La tabla de Finanzas solo suma los conceptos
-- que el código conoce: si un registro cambiara de tipo antes de publicar el código, ese monto faltaría en los totales.
-- No mueve ningún registro. El dinero sigue en el mismo fondo que «Otros ingresos» (cuota ordinaria, salvo fondo elegido a mano).
set local lock_timeout = '5s';

alter table public.ingresos_varios drop constraint ingresos_varios_tipo_check,
  add constraint ingresos_varios_tipo_check check (tipo = any (array['pago_no_identificado','cheque_devuelto','prestamo','pago_proveedor_devuelto','mantenimiento','fondo_reserva','extraordinario','multa','tag','reservacion_palapa','otro']));

-- Nombre en los reportes: Finanzas (reporte_movimientos) y Fondos (estado_fondos)
do $$
declare f text; d text; n text;
begin
  foreach f in array array['public.reporte_movimientos', 'public.estado_fondos'] loop
    d := pg_get_functiondef(f::regproc);
    if position('''reservacion_palapa''' in d) > 0 then continue; end if;
    n := replace(d, 'when ''tag'' then ''Tags''', 'when ''tag'' then ''Tags'' when ''reservacion_palapa'' then ''Reservación de palapa''');
    if n = d then raise exception '%: no encontré los nombres de los tipos de ingreso', f; end if;
    execute n;
  end loop;
end $$;

-- Para regresar (primero devolver los registros a su tipo anterior, luego el código anterior y al final esto):
--   repetir el «alter table» sin 'reservacion_palapa' y, en las dos funciones, quitar «when 'reservacion_palapa' then 'Reservación de palapa'».
