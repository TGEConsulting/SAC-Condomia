-- Pago anual con descuento: reglas con datos inventados y reloj de prueba
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
create or replace function di(que text, da text, espera text) returns text language sql as $$ select case when da like espera then 'ok   ' || que else 'FALLA ' || que || ' → ' || coalesce(da, 'nulo') || ' (esperaba ' || espera || ')' end $$;
create or replace function intenta(uid int, q text) returns text language plpgsql as $$ declare r text; begin
  perform set_config('prueba.uid', '00000000-0000-0000-0000-00000000000' || uid, true);
  execute q into r; perform set_config('prueba.uid', '', true); return coalesce(r, 'nada');
exception when others then perform set_config('prueba.uid', '', true); return sqlerrm; end $$;
create or replace function dia(d date) returns void language plpgsql as $$ begin update private.reloj set hoy = d; perform private.automatizar_condominio(r) from public.cobranza_reglas r; end $$;
create or replace function saldo(u text, m numeric, f date, reg boolean default true) returns void language sql as $$ insert into public.saldos_favor(condominio_id, unidad, monto, creado_en, ingreso_registrado) values ('00000000-0000-0000-0000-0000000000c1', u, m, (f + interval '12 hours') at time zone 'America/Mexico_City', reg) $$;
create or replace function registra(u text, mes int, uid int default 1) returns text language sql as $$ select intenta(uid, format('select case when public.registrar_pago_anual(''00000000-0000-0000-0000-0000000000c1'', %L, 2027, %s) is null then null else ''registrado'' end', u, mes)) $$;
create or replace function cuota(u text, m int) returns text language sql as $$ select string_agg(monto || ' ' || recargo || ' ' || estado, ', ') from public.cuotas where unidad = u and tipo = 'ordinaria' and periodo = make_date(2027, m, 1) $$;
create or replace function candidatas() returns text language sql as $$ select intenta(1, $q$select string_agg(unidad || ':' || mes || ':' || necesario, ', ' order by unidad) from public.pago_anual_candidatas('00000000-0000-0000-0000-0000000000c1', 2027)$q$) $$;

create or replace function pendientes() returns text language sql as $$ select intenta(1, $q$select string_agg(unidad || ':' || mes || ':' || enero_falta || '+' || resto || ':faltan ' || falta, ', ' order by unidad) from public.pago_anual_pendientes('00000000-0000-0000-0000-0000000000c1', 2027)$q$) $$;
create or replace function opciones(uid int, u text) returns text language sql as $$ select intenta(uid, format($q$select string_agg(anio || '-' || mes || ':' || total || ':' || enero_falta || '+' || resto || ':faltan ' || falta, ', ' order by mes) from public.pago_anual_opciones('00000000-0000-0000-0000-0000000000c1', %L)$q$, u)) $$;

begin;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.condominios values (:c1, 'Uno'), ('00000000-0000-0000-0000-0000000000c2', 'Dos');
insert into public.inscripciones(user_id, condominio_id, rol, unidad) values ('00000000-0000-0000-0000-000000000001', :c1, 'administrador', null), ('00000000-0000-0000-0000-000000000002', :c1, 'residente', '1'), ('00000000-0000-0000-0000-000000000003', :c1, 'comite', null), ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c2', 'administrador', null), ('00000000-0000-0000-0000-000000000005', :c1, 'residente', '2');
insert into public.unidades(condominio_id, numero, cuota_mensual) select :c1, n::text, 1250 from generate_series(1, 12) n;
insert into public.cobranza_reglas(condominio_id) values (:c1);
select private.generar_cuotas_mes_core(:c1, '2027-01-01', 10, 'ordinaria', null) \gset
select saldo('1', 600, '2026-11-05'), saldo('1', 12950, '2026-12-03') \gset
select di('regla apagada: nadie es candidata', candidatas(), 'nada');
select di('regla apagada: no se puede registrar', registra('1', 1), 'No hay descuento%');
update public.cobranza_reglas set anual_desc_enero = 10, anual_desc_febrero = 5;
select di('con la regla, la casa 1 cubre el año', candidatas(), '1:1:13500.00');
select di('un vecino no puede registrar', registra('1', 1, 2), 'Sin permiso');
select di('el comité no puede registrar', registra('1', 1, 3), 'Sin permiso');
select di('otro condominio no puede registrar', registra('1', 1, 4), 'Sin permiso');
select di('mes inválido', registra('1', 3), 'Mes de descuento%');
select di('casa que no existe', registra('99', 1), 'La unidad no existe%');
delete from public.notificaciones;
select di('la administración registra', registra('1', 1), 'registrado');
select di('  enero queda en 1,125 y pagado', cuota('1', 1), '1125.00 0 pagada');
select di('  el recibo no cuenta otra vez como ingreso', (select bool_and(sin_ingreso)::text || ' ' || string_agg(nota, ',') from public.abonos), 'true Pago anual 2027');
select di('  sobran 50 a favor', (select sum(monto - aplicado)::text from public.saldos_favor where unidad = '1'), '50.00');
select di('  quedan 12,375 apartados', (select (por_aplicar + por_aplicar_sin_ingreso)::text from public.pagos_anuales), '12375.00');
select di('  la cuota mensual de la casa sigue en 1,250', (select cuota_mensual::text from public.unidades where numero = '1'), '1250');
select di('  las demás casas no cambian', cuota('2', 1), '1250 0 pendiente');
select di('  no se registra dos veces', registra('1', 1), 'La casa ya tiene%');
select di('  ya no sale como candidata', candidatas(), 'nada');

-- Enero: la 2 paga por aviso (el sobrante cuenta como ingreso al aplicarse), la 3 paga tarde, la 4 se queda corta, la 5 ya pagó enero
select dia('2027-01-15') \gset
insert into public.avisos_pago values ('00000000-0000-0000-0000-0000000000a2', '2027-01-20');
select private.aplicar_abono((select id from public.cuotas where unidad = '2'), 1250, 'transferencia', null, '2027-01-20', null, null, null) \gset
insert into public.saldos_favor(condominio_id, unidad, monto, aviso_id, creado_en) values (:c1, '2', 12250, '00000000-0000-0000-0000-0000000000a2', '2027-02-09 18:00Z');
select saldo('3', 13500, '2027-02-01'), saldo('4', 13499, '2027-01-31'), saldo('7', 13500, '2027-01-31') \gset
select dia('2027-02-01') \gset
select di('1 de febrero: la casa 1 nace en 1,125 y pagada', cuota('1', 2), '1125.00 0 pagada');
select di('  sin recargo de enero', cuota('1', 1), '1125.00 0 pagada');
select di('  las demás nacen en 1,250', cuota('4', 2), '1250 0 pendiente');
select di('  y a quien no pagó enero le sale recargo', cuota('4', 1), '1250 200 pendiente');
select di('  se generaron las 12', (select cantidad::text from public.automatizacion_log where accion = 'generar_cuotas' and detalle like '%febrero%'), '12');
select di('  la casa 1 no recibe «Nueva cuota»', (select count(*)::text from public.notificaciones where user_id = '00000000-0000-0000-0000-000000000002' and titulo = 'Nueva cuota'), '0');
select di('  la 2 sí', (select count(*)::text from public.notificaciones where user_id = '00000000-0000-0000-0000-000000000005' and titulo = 'Nueva cuota'), '1');
select di('correr otra vez el mismo día no duplica', (select dia('2027-02-01')::text || cuota('1', 2) || (select count(*) from public.cuotas where periodo = '2027-02-01')), '1125.00 0 pagada12');
select di('cuenta la fecha del depósito, no la de captura', registra('2', 1), 'registrado');
select di('  con enero pagado en 1,250, reparte 12,250 en 11 meses', cuota('2', 1) || ' | ' || cuota('2', 2), '1250 0 pagada | 1113.63 0 pagada');
select di('  y ese dinero sí cuenta como ingreso al aplicarse', (select sin_ingreso::text from public.abonos a join public.cuotas c on c.id = a.cuota_id where c.unidad = '2' and c.periodo = '2027-02-01'), 'false');
select di('pagó el 1 de febrero: no alcanza el 10 %', registra('3', 1), 'El saldo a favor no alcanza%');
select di('  ni el 5 % sin haber pagado enero', registra('3', 2), 'Para el descuento de febrero%');
select di('le falta $1', registra('4', 1), 'El saldo a favor no alcanza: faltan $1.00.');
select di('depósito del 31 de enero capturado en febrero: entra', registra('7', 1), 'registrado');
select di('  se le quita el recargo de enero', cuota('7', 1) || ' | ' || cuota('7', 2), '1125.00 0 pagada | 1125.00 0 pagada');

-- Febrero al 5 %
select private.aplicar_abono((select id from public.cuotas where unidad = '5' and periodo = '2027-01-01'), 1450, 'transferencia', null, '2027-02-03', null, null, null), saldo('5', 13000, '2027-02-28') \gset
select di('candidatas de febrero', candidatas(), '5:2:13000.00');
select di('febrero con enero pagado: 5 %', registra('5', 2), 'registrado');
select di('  13,000 en 11 meses', cuota('5', 2), '1181.81 0 pagada');
select di('  no toca el recargo que ya pagó de enero', cuota('5', 1), '1250 200 pagada');

-- Convenio y abono parcial
insert into private.convenidas select id from public.cuotas where unidad = '6' and periodo = '2027-01-01';
select saldo('6', 13500, '2027-01-10'), saldo('8', 13000, '2027-01-10'), saldo('9', 12000, '2027-01-10') \gset
select di('con una cuota en convenio no procede', registra('6', 1), 'Una cuota de ese año está en un convenio%');
select private.aplicar_abono((select id from public.cuotas where unidad = '8' and periodo = '2027-01-01'), 500, 'transferencia', null, '2027-01-05', null, null, null), private.aplicar_abono((select id from public.cuotas where unidad = '9' and periodo = '2027-01-01'), 1200, 'transferencia', null, '2027-01-05', null, null, null) \gset
select di('con un abono parcial de 500, descuenta lo ya abonado', registra('8', 1), 'registrado');
select di('  y enero se completa', cuota('8', 1), '1125.00 0 pagada');
select di('con un abono mayor que la cuota con descuento, avisa', registra('9', 1), 'Una cuota abierta ya tiene abonado%');

-- Generación manual con monto igual
select di('generar marzo a mano con 1,300 respeta a la casa 1', intenta(1, $q$select public.generar_cuotas_mes_monto('00000000-0000-0000-0000-0000000000c1', '2027-03-01', 10, 'ordinaria', null, 1300)$q$) || ' ' || cuota('1', 3) || ' ' || cuota('4', 3), '12 1125.00 0 pagada 1300 0 pendiente');
select private.generar_cuotas_mes_core(:c1, '2027-03-01', 10, 'fondo_reserva', null) \gset
select di('el fondo de reserva no lleva descuento', (select monto || ' ' || estado from public.cuotas where unidad = '1' and tipo = 'fondo_reserva'), '1250 pendiente');

-- Cambiar la cuota de todas a mitad de año no afecta a quien ya pagó
update public.unidades set cuota_mensual = 1400;
select count(dia(make_date(2027, m, 1))) from generate_series(4, 12) m \gset
select di('todo el año: casa 1 paga 12 × 1,125 = 13,500', (select count(*) || ' ' || sum(monto_pagado) || ' ' || count(*) filter (where estado = 'pagada') || ' ' || sum(recargo) from public.cuotas where unidad = '1' and tipo = 'ordinaria'), '12 13500.00 12 0');
select di('  casa 2 paga 13,500 exactos, con los centavos en diciembre', (select sum(monto_pagado) || ' ' || count(*) filter (where estado = 'pagada') from public.cuotas where unidad = '2' and tipo = 'ordinaria') || ' ' || cuota('2', 12), '13500.00 12 1113.70 0 pagada');
select di('  casa 5 paga 14,250 más su recargo de enero', (select sum(monto) || ' ' || sum(recargo) || ' ' || count(*) filter (where estado = 'pagada') from public.cuotas where unidad = '5' and tipo = 'ordinaria'), '14250.00 200 12');
select di('  no queda dinero apartado', (select sum(por_aplicar + por_aplicar_sin_ingreso)::text from public.pagos_anuales), '0.00');
select di('  ni hubo errores en la automatización', (select count(*)::text from public.automatizacion_log where accion = 'error'), '0');
select di('  quien no pagó el año sigue con la cuota normal', cuota('10', 12), '1400 0 pendiente');
select dia('2028-01-01') \gset
select di('enero de 2028 vuelve a la cuota normal', (select monto || ' ' || estado from public.cuotas where unidad = '1' and periodo = '2028-01-01'), '1400 pendiente');
rollback;

-- Cancelar
begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.condominios values (:c1, 'Uno');
insert into public.inscripciones(user_id, condominio_id, rol, unidad) values ('00000000-0000-0000-0000-000000000001', :c1, 'administrador', null), ('00000000-0000-0000-0000-000000000002', :c1, 'residente', '1');
insert into public.unidades(condominio_id, numero, cuota_mensual) values (:c1, '1', 1250), (:c1, '2', 1250);
insert into public.cobranza_reglas(condominio_id, anual_desc_enero, anual_desc_febrero) values (:c1, 10, 5);
select private.generar_cuotas_mes_core(:c1, '2027-01-01', 10, 'ordinaria', null) \gset
select saldo('1', 5000, '2027-01-10', false), saldo('1', 9000, '2027-01-12') \gset
select di('mezcla de saldos', registra('1', 1), 'registrado');
select di('  aparta en orden de depósito', (select por_aplicar || ' ' || por_aplicar_sin_ingreso from public.pagos_anuales), '7375.00 5000');
select di('un vecino no cancela', intenta(2, 'select public.cancelar_pago_anual(id, ''x'')::text from public.pagos_anuales'), 'Sin permiso');
select di('cancelar pide motivo', intenta(1, 'select public.cancelar_pago_anual(id, '' '')::text from public.pagos_anuales'), 'Escribe el motivo%');
select di('la administración cancela y regresa lo no usado', intenta(1, 'select public.cancelar_pago_anual(id, ''Error de captura'')::text from public.pagos_anuales'), '12375.00');
select di('  a favor quedan 12,875, separados como estaban', (select string_agg(ingreso_registrado || ' ' || s, ', ' order by ingreso_registrado) from (select ingreso_registrado, sum(monto - aplicado) s from public.saldos_favor group by 1) x), 'false 5000, true 7875.00');
select di('  no se cancela dos veces', intenta(1, 'select public.cancelar_pago_anual(id, ''x'')::text from public.pagos_anuales'), 'Este pago anual ya estaba%');
select dia('2027-02-01') \gset
select di('  febrero sale normal', cuota('1', 2), '1250 0 pendiente');
select di('se puede registrar de nuevo en febrero con su depósito de enero', registra('1', 1) || ' ' || cuota('1', 2), 'registrado 1125.00 0 pagada');
-- Si algo falla con una casa, las cuotas de todas salen y al día siguiente se reintenta
update public.pagos_anuales set por_aplicar = 0, por_aplicar_sin_ingreso = 0 where estado = 'activo';
select dia('2027-03-01') \gset
select di('sin dinero apartado, la cuota queda por cobrar y no truena', cuota('1', 3) || ' ' || cuota('2', 3), '1125.00 0 pendiente 1250 0 pendiente');
update public.pagos_anuales set por_aplicar = 1125 where estado = 'activo';
select dia('2027-04-01') \gset
select di('  se reintenta antes de cobrar el recargo', cuota('1', 3), '1125.00 0 pagada');
-- Permisos de la tabla
set local role authenticated; set local prueba.uid = '00000000-0000-0000-0000-000000000002';
select di('el dueño ve los de su casa', (select count(*)::text from public.pagos_anuales), '2');
select di('  y no puede escribirlos', (has_table_privilege('authenticated', 'public.pagos_anuales', 'insert') or has_table_privilege('authenticated', 'public.pagos_anuales', 'update') or has_table_privilege('anon', 'public.pagos_anuales', 'select'))::text, 'false');
select di('  ni llamar las funciones internas', has_function_privilege('authenticated', 'private.anual_cubrir(uuid)', 'execute')::text, 'false');
reset role;
rollback;

-- Opciones del propietario y casas a las que les falta algo
begin;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.condominios values (:c1, 'Uno');
insert into public.inscripciones(user_id, condominio_id, rol, unidad) values ('00000000-0000-0000-0000-000000000001', :c1, 'administrador', null), ('00000000-0000-0000-0000-000000000002', :c1, 'residente', '1'), ('00000000-0000-0000-0000-000000000005', :c1, 'residente', '2');
insert into public.unidades(condominio_id, numero, cuota_mensual) select :c1, n::text, 1250 from generate_series(1, 6) n;
insert into public.cobranza_reglas(condominio_id) values (:c1);
select private.generar_cuotas_mes_core(:c1, '2027-01-01', 10, 'ordinaria', null) \gset
update private.reloj set hoy = '2026-12-29';
select di('opciones con la regla apagada: ninguna', opciones(2, '1'), 'nada');
update public.cobranza_reglas set anual_desc_enero = 10, anual_desc_febrero = 5;
select di('en diciembre ve las del año que viene', opciones(2, '1'), '2027-1:13500.00:0+13500.00:faltan 13500.00, 2027-2:14250.00:1250+13000.00:faltan 14250.00');
select di('  no ve las de otra casa', opciones(2, '2'), 'Sin permiso');
select di('  ni la administración usa esa función', opciones(1, '1'), 'Sin permiso');
select di('  un vecino no ve a quién le falta', intenta(2, $q$select count(*)::text from public.pago_anual_pendientes('00000000-0000-0000-0000-0000000000c1', 2027)$q$), 'Sin permiso');
select dia('2027-01-08') \gset
select private.aplicar_abono((select id from public.cuotas where unidad = '1'), 1250, 'transferencia', null, '2027-01-08', null, null, null) \gset
select di('con enero pagado, le falta el resto', opciones(2, '1'), '2027-1:13500.00:0+12250.00:faltan 12250.00, 2027-2:14250.00:0+13000.00:faltan 13000.00');
select saldo('2', 13500, '2027-01-20'), saldo('3', 13000, '2027-01-20'), saldo('4', 500, '2027-01-20') \gset
select di('si su saldo ya cubre el año, no le falta nada', opciones(5, '2'), '2027-1:13500.00:0+13500.00:faltan 0%');
select di('a quién le falta: solo la 3, le faltan 500', pendientes(), '3:1:0+13500.00:faltan 500.00');
select dia('2027-02-10') \gset
select di('en febrero ya no ofrece el 10 %', opciones(2, '1'), '2027-2:14250.00:0+13000.00:faltan 13000.00');
select saldo('5', 14250, '2027-02-09'), saldo('6', 14450, '2027-02-09') \gset
select di('febrero sin pagar enero: 1,450 con recargo más 13,000', pendientes(), '3:2:1450+13000.00:faltan 1450.00, 5:2:1450+13000.00:faltan 200.00, 6:2:1450+13000.00:faltan 0.00');
select di('  la 6 no se registra todavía', registra('6', 2), 'Para el descuento de febrero%');
select intenta(1, $q$select public.aplicar_saldo_favor((select id from public.cuotas where unidad = '6' and periodo = '2027-01-01'))::text$q$) \gset
select di('  aplica su saldo a enero y ya se registra', candidatas() || ' ' || registra('6', 2) || ' ' || cuota('6', 1) || ' ' || cuota('6', 2), '%6:2:13000.00 registrado 1250 200 pagada 1181.81 0 pagada');
select di('  y su dinero alcanza justo', (select sum(monto - aplicado)::text from public.saldos_favor where unidad = '6'), '0');
select dia('2027-03-05') \gset
select di('en marzo no hay opciones', opciones(2, '1'), 'nada');
select di('  y a quien no completó ya no se le espera', pendientes(), 'nada');
rollback;
