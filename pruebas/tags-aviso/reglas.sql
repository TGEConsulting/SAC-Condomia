-- Tags en el aviso de pago: reglas con datos inventados. Usuarios: 1 administra, 2 propietario de la casa 1, 3 residente de la 2, 4 de otro condominio.
create or replace function di(que text, da text, espera text) returns text language sql as $$ select case when da like espera then 'ok   ' || que else 'FALLA ' || que || ' → ' || coalesce(da, 'nulo') || ' (esperaba ' || espera || ')' end $$;
create or replace function intenta(uid int, q text) returns text language plpgsql as $$ declare r text; begin
  perform set_config('prueba.uid', '00000000-0000-0000-0000-00000000000' || uid, true);
  execute q into r; perform set_config('prueba.uid', '', true); return coalesce(r, 'nada');
exception when others then perform set_config('prueba.uid', '', true); return sqlerrm; end $$;
-- El residente inserta directo, con sus permisos, como la aplicación
create or replace function avisa(n int, uid int, u text, m numeric, p int, v int, cuotas uuid[] default null, extra text default '') returns text language plpgsql as $$ declare r text; begin
  perform set_config('prueba.uid', '00000000-0000-0000-0000-00000000000' || uid, true);
  set local role authenticated;
  execute format('insert into public.avisos_pago(id, condominio_id, unidad, user_id, monto, fecha, tags_peatonales, tags_vehiculares, cuotas%s) values (%L, %L, %L, %L, %s, ''2027-01-05'', %s, %s, %L%s)',
    case when extra = '' then '' else ', precio_tag_vehicular, tag_cuotas' end, ('a0000000-0000-0000-0000-' || lpad(n::text, 12, '0')), '00000000-0000-0000-0000-0000000000c1', u, '00000000-0000-0000-0000-00000000000' || uid, m, p, v, cuotas, extra);
  reset role; perform set_config('prueba.uid', '', true); return 'enviado';
exception when others then reset role; perform set_config('prueba.uid', '', true); return sqlerrm; end $$;
create or replace function aviso(n int) returns uuid language sql immutable as $$ select ('a0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function resuelve(n int, cs uuid[], p int, v int, m numeric default null, sin boolean default false, uid int default 1, f date default null) returns text language sql as $$
  select intenta(uid, format('select public.resolver_aviso_pago_tags(%L, %L, %s, %s, %s, %s, %L, %L)', aviso(n), cs, p, v, coalesce(m::text, 'null'), case when sin then 'null' else '''00000000-0000-0000-0000-0000000000b1''' end, sin, f)) $$;
create or replace function enero(u text) returns uuid language sql as $$ select id from public.cuotas where unidad = u and tipo = 'ordinaria' and periodo = '2027-01-01' $$;
create or replace function cargos(u text) returns text language sql as $$ select string_agg(concepto || ' ' || monto || ' ' || monto_pagado || ' ' || estado, ', ' order by concepto) from public.cuotas where unidad = u $$;
create or replace function debe(u text) returns text language sql as $$ select coalesce(sum(monto + recargo - monto_pagado), 0)::text from public.cuotas where unidad = u and estado in ('pendiente', 'vencida') $$;
create or replace function favor(u text) returns text language sql as $$ select coalesce(sum(monto - aplicado), 0)::text from public.saldos_favor where unidad = u $$;
create or replace function ultima(uid int) returns text language sql as $$ select titulo || ': ' || cuerpo from public.notificaciones where user_id = ('00000000-0000-0000-0000-00000000000' || uid)::uuid order by ctid desc limit 1 $$;
grant all on all tables in schema public to authenticated; grant usage on schema auth to authenticated; grant execute on all functions in schema public to authenticated;
grant execute on function private.tiene_rol(uuid, public.rol_tge[]), private.es_residente_de_unidad(uuid, text), private.es_miembro(uuid) to authenticated;

begin;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.condominios values ('00000000-0000-0000-0000-0000000000c1', 'Uno'), ('00000000-0000-0000-0000-0000000000c2', 'Dos');
insert into public.inscripciones(user_id, condominio_id, rol, unidad) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'administrador', null), ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'residente', '1'), ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'residente', '2'), ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c2', 'administrador', null);
insert into public.unidades(condominio_id, numero, cuota_mensual) select '00000000-0000-0000-0000-0000000000c1', n::text, 1250 from generate_series(1, 5) n;
insert into public.cobranza_reglas(condominio_id) values ('00000000-0000-0000-0000-0000000000c1');
insert into public.cuentas(id, condominio_id, nombre) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'Banco');
update private.reloj set hoy = '2027-01-06';
select private.generar_cuotas_mes_core('00000000-0000-0000-0000-0000000000c1', '2027-01-01', 10, 'ordinaria', null) \gset
delete from public.notificaciones;

select di('sin precios no se puede pedir un tag', avisa(1, 2, '1', 80, 1, 0), 'Por ahora no puedes pedir tags peatonales%');
select di('un aviso sin tags sigue igual', avisa(1, 2, '1', 1250, 0, 0), 'enviado');
select di('  y la notificación también', ultima(1), 'Nuevo aviso de pago: Unidad 1 avisa un pago de $1,250.00');
update public.cobranza_reglas set precio_tag_peatonal = 80, precio_tag_vehicular = 120;
select di('un vecino ve los precios', intenta(2, $$select peatonal || ' ' || vehicular from public.precios_tags('00000000-0000-0000-0000-0000000000c1')$$), '80 120');
select di('otro condominio no', intenta(4, $$select peatonal || ' ' || vehicular from public.precios_tags('00000000-0000-0000-0000-0000000000c1')$$), 'Sin permiso');
select di('el monto debe alcanzar para los tags', avisa(2, 2, '1', 199, 1, 1), 'El monto debe incluir tus tags: al menos $200.00.');
select di('no más de 10', avisa(2, 2, '1', 5000, 11, 0), '%check%');
select di('no para otra casa', avisa(2, 2, '2', 200, 1, 1), '%row-level security%');

select di('pide enero, 1 peatonal y 1 vehicular', avisa(2, 2, '1', 1450, 1, 1, array[enero('1')]), 'enviado');
select di('  la administración lo lee en su notificación', ultima(1), 'Nuevo aviso de pago: Unidad 1 avisa un pago de $1,450.00 y pide 1 tag peatonal y 1 tag vehicular');
select di('  avisar no crea ningún cargo', cargos('1'), 'Cuota ordinaria enero de 2027 1250 0 pendiente');
update public.cobranza_reglas set precio_tag_vehicular = 999;
select di('un vecino no confirma', resuelve(2, array[enero('1')], 1, 1, uid => 2), 'Sin permiso');
select di('otro condominio no confirma', resuelve(2, array[enero('1')], 1, 1, uid => 4), 'Sin permiso');
select di('no se registran más de los pedidos', resuelve(2, array[enero('1')], 2, 1), 'No puedes registrar más tags%');
select di('ni con cantidades negativas', resuelve(2, array[enero('1')], -1, 1), 'No puedes registrar más tags%');
select di('si el monto no alcanza para los tags, no registra nada', resuelve(2, array[enero('1')], 1, 1, 150), 'El monto no alcanza para los tags ($200.00)%');
select di('  ni deja cargos sueltos', cargos('1') || ' ' || debe('1'), 'Cuota ordinaria enero de 2027 1250 0 pendiente 1250');
select di('la administración confirma, con el precio del día del aviso', resuelve(2, array[enero('1')], 1, 1), 'R-%, R-%, R-%');
select di('  tres recibos: la cuota completa y cada tag', cargos('1'), 'Cuota ordinaria enero de 2027 1250 1250% pagada, Tag peatonal 80 80% pagada, Tag vehicular 120 120% pagada');
select di('  no debe nada ni le sobra', debe('1') || ' ' || favor('1'), '0 0');
select di('  sin «Nueva cuota»', (select count(*)::text from public.notificaciones where titulo = 'Nueva cuota'), '0');
select di('  al vecino le dice qué se registró', ultima(2), 'Pago registrado: Registramos tu pago de $1,450.00, con tag peatonal y tag vehicular (folios R-%, R-%, R-%).');
select di('  en el banco salen como Tag', intenta(1, $$select string_agg(clase || ' ' || ingreso, ', ' order by clase, ingreso) from public.estado_cuenta_banco('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '2027-01-01') where tipo = 'pago'$$), 'Cuota ordinaria 1250.00, Tag 80.00, Tag 120.00');
select di('  no se confirma dos veces', resuelve(2, array[enero('1')], 1, 1), 'Este aviso ya fue resuelto%');
select di('cancelar deshace los tres pagos', intenta(1, format('select public.cancelar_resolucion_aviso(%L)', aviso(2))), 'Se cancelaron los pagos con folios R-%, R-%, R-%.');
select di('  la casa vuelve a deber solo enero, sin cargos de tag', cargos('1') || ' ' || debe('1'), 'Cuota ordinaria enero de 2027 1250 0 pendiente 1250');
select di('  el aviso conserva lo que pidió', (select estado || ' ' || tags_peatonales || ' ' || tags_vehiculares || ' ' || precio_tag_vehicular || ' ' || (cuotas = array[enero('1')])::text || ' ' || (tag_cuotas is null)::text from public.avisos_pago where id = aviso(2)), 'pendiente 1 1 120 true true');
select di('se puede confirmar otra vez, con menos tags', resuelve(2, array[enero('1')], 0, 1), 'R-%, R-%');
select di('  lo que sobra queda a favor', cargos('1') || ' ' || favor('1'), 'Cuota ordinaria enero de 2027 1250 1250% pagada, Tag vehicular 120 120% pagada 80%');
update public.saldos_favor set aplicado = 10 where unidad = '1';
select di('con el saldo a favor ya usado, no se cancela', intenta(1, format('select public.cancelar_resolucion_aviso(%L)', aviso(2))), 'No se puede cancelar: el saldo a favor%');
select di('  y los tags siguen', cargos('1'), '%Tag vehicular 120 120% pagada');

-- Casa 2: debe enero y solo paga un tag, con centavos de su número de casa
update public.cobranza_reglas set precio_tag_vehicular = 120;
select di('solo un tag, sin cuota', avisa(3, 3, '2', 120.02, 0, 1), 'enviado');
select di('  se confirma sin marcar cuotas', resuelve(3, null, 0, 1), 'R-2%');
select di('  enero sigue debiéndose completo', cargos('2') || ' ' || debe('2'), 'Cuota ordinaria enero de 2027 1250 0 pendiente, Tag vehicular 120 120.02 pagada 1250');
select di('  un solo folio en el mensaje', ultima(3), 'Pago registrado: Registramos tu pago de $120.02, con tag vehicular (folio R-%).');
select di('  cancelar también funciona', intenta(1, format('select public.cancelar_resolucion_aviso(%L)', aviso(3))), 'Se cancelaron los pagos con folios R-%');
select di('  sin cargos sueltos', cargos('2'), 'Cuota ordinaria enero de 2027 1250 0 pendiente');
select di('otra vez, con la fecha corregida', resuelve(3, null, 0, 1, f => '2027-01-04'), 'R-%');
select di('  el recibo y el cargo llevan esa fecha', (select string_agg(c.vence || ' ' || b.fecha || ' ' || c.periodo || ' ' || c.tipo, '') from public.cuotas c join public.abonos b on b.cuota_id = c.id where c.unidad = '2'), '2027-01-04 2027-01-04 2027-01-01 extraordinaria');

-- El pago no alcanza para todo: los tags primero y la cuota queda con su saldo
select di('2 peatonales y parte de enero', avisa(4, 3, '2', 660, 2, 0, array[enero('2')]), 'enviado');
select di('  se confirma', resuelve(4, array[enero('2')], 2, 0), 'R-%, R-%');
select di('  los tags completos y enero con abono', cargos('2'), 'Cuota ordinaria enero de 2027 1250 500% pendiente, Tag peatonal (2) 160 160% pagada, Tag vehicular 120 120% pagada');
select di('sin abonar: recibo sin ingreso', avisa(5, 3, '2', 80, 1, 0) || ' ' || resuelve(5, null, 1, 0, sin => true), 'enviado R-%');
select di('  no suma al banco', (select bool_and(b.sin_ingreso)::text from public.abonos b join public.cuotas c on c.id = b.cuota_id where c.concepto = 'Tag peatonal' and c.unidad = '2'), 'true');
select di('otro aviso pendiente no crea cargos', avisa(6, 3, '2', 80, 1, 0) || (select count(*) from public.cuotas where unidad = '2'), 'enviado4');

-- Nadie se pone su propio precio ni liga cargos ajenos
select di('un aviso con precio inventado se recibe', avisa(7, 3, '2', 120, 0, 1, null, $$, 1, '{00000000-0000-0000-0000-0000000000ff}'$$), 'enviado');
select di('  pero vale el precio del condominio y no liga cargos', (select precio_tag_vehicular || ' ' || (tag_cuotas is null)::text from public.avisos_pago where id = aviso(7)), '120 true');

-- Casa 4 con convenio: un aviso pendiente detiene su bloqueo, pero solo por lo que es para cuotas
insert into public.convenios_pago(id, condominio_id, unidad, estado, creado_en) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', '4', 'autorizado', now() - interval '1 day');
insert into public.avisos_pago(id, condominio_id, unidad, user_id, monto, fecha, tags_peatonales, tags_vehiculares) values (aviso(9), '00000000-0000-0000-0000-0000000000c1', '4', '00000000-0000-0000-0000-000000000003', 780, '2027-01-05', 1, 1);
select di('con convenio, lo pagado por tags no cuenta como abono', (select avisado::text from private.convenio_calculo('00000000-0000-0000-0000-0000000000d1', '2027-01-06')), '580');

-- Varias cuotas sin tags: el reparto y el mensaje no cambian
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, periodo, tipo) values ('00000000-0000-0000-0000-0000000000c1', '3', 'Fondo', 100, '2026-12-10', '2026-12-01', 'fondo_reserva');
insert into public.avisos_pago(id, condominio_id, unidad, user_id, monto, fecha) values (aviso(8), '00000000-0000-0000-0000-0000000000c1', '3', '00000000-0000-0000-0000-000000000003', 1350, '2027-01-05');
select di('sin tags, el reparto de siempre', intenta(1, format('select public.resolver_aviso_pago_varias(%L, (select array_agg(id) from public.cuotas where unidad = ''3''))', aviso(8))), 'R-%, R-%');
select di('  y su mensaje', ultima(3), 'Pago registrado: Registramos tu pago de $1,350.00 en 2 cuotas (folios R-%, R-%).');
rollback;
