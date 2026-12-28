-- Reglas de los convenios de pago, con datos inventados. Corre después de base.sql y de la migración.
\set ON_ERROR_STOP 1
create function pg_temp.di(n text, ok boolean) returns text language sql as $$ select case when ok then 'ok  ' else 'FALLA ' end || n $$;
create function pg_temp.id(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || x)::uuid $$;
create function pg_temp.como(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(pg_temp.id(u)::text, ''), false) $$;
create function pg_temp.hoy(d date) returns void language sql as $$ select set_config('convenios.hoy', d::text, false) $$;
create function pg_temp.c1() returns uuid language sql immutable as $$ select '10000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.firma() returns text language sql as $$ select 'data:image/png;base64,' || repeat('A', 900) $$;
create function pg_temp.falla(q text) returns text language plpgsql as $$ begin execute q; return 'SIN ERROR'; exception when others then return sqlerrm; end $$;
create function pg_temp.bloq(u text) returns boolean language sql as $$ select por_morosidad or por_fondo from private.bloqueo_unidad(pg_temp.c1(), u) $$;
create function pg_temp.pide(u text, n int, d int, a numeric default null) returns uuid language sql as $$ select public.solicitar_convenio(pg_temp.c1(), u, n, d, coalesce(a, (select sum(saldo) from private.cuotas_para_convenio(pg_temp.c1(), u))), pg_temp.firma(), '1.1.1.1', 'prueba') $$;
create function pg_temp.conv(u text) returns public.convenios_pago language sql as $$ select * from public.convenios_pago where condominio_id = pg_temp.c1() and unidad = u order by creado_en desc, id limit 1 $$;
create function pg_temp.decide(p uuid, d text, m text default null, n int default null, dia int default null, l text default null, a text default null) returns text language sql as $$ select public.resolver_convenio(p, d, m, n, dia, l, a) $$;
create function pg_temp.sit(p uuid) returns text language sql as $$ select private.convenio_json(p)->>'situacion' $$;
create function pg_temp.avisos(p uuid, k text) returns bigint language sql as $$ select count(*) from public.convenio_avisos where convenio_id = p and clave like k $$;
-- Paga de la cuota más antigua a la más nueva, solo cuotas del convenio
create function pg_temp.paga(p uuid, m numeric) returns void language plpgsql as $$ declare q record; r numeric := m; x numeric; begin
  for q in select c.* from public.cuotas c join public.convenio_cuotas k on k.cuota_id = c.id where k.convenio_id = p and c.estado <> 'pagada' order by c.vence, c.id loop
    exit when r <= 0; x := least(r, q.monto + q.recargo - q.monto_pagado); r := r - x;
    update public.cuotas set monto_pagado = monto_pagado + x, estado = case when monto_pagado + x >= monto + recargo - 0.009 then 'pagada' else estado end where id = q.id;
  end loop; end $$;
-- n cuotas de mantenimiento con recargo, hasta diciembre de 2026
create function pg_temp.debe(u text, n int, fondo numeric) returns void language sql as $$
  insert into public.cuotas(condominio_id, unidad, concepto, monto, recargo, vence, tipo, periodo) select pg_temp.c1(), u, 'Mantenimiento ' || g, 950, 200, (date '2026-12-28' - make_interval(months => g))::date, 'ordinaria', (date '2026-12-01' - make_interval(months => g))::date from generate_series(0, n - 1) g;
  insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo) select pg_temp.c1(), u, 'Fondo de reserva', fondo, '2026-11-08', 'fondo_reserva' where fondo > 0 $$;

insert into auth.users(id, email) select pg_temp.id(x), x || '@ejemplo.test' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9']) x;
insert into public.perfiles(id, nombre) select id, 'Persona ' || left(email, 2) from auth.users on conflict do nothing;
insert into public.condominios(id, nombre) values (pg_temp.c1(), 'Residencial Los Encinos'), ('10000000-0000-0000-0000-000000000002', 'Otro');
insert into public.unidades(condominio_id, numero, propietario, cuota_mensual) select pg_temp.c1(), x, 'Dueño ' || x, 1250 from unnest(array['12','20','30','40','53','60','70','80','90']) x;
insert into public.contactos_unidad(condominio_id, unidad, nombre, correo, tipo) values (pg_temp.c1(),'12','Laura Ejemplo','a1@ejemplo.test','propietario'), (pg_temp.c1(),'12','Inquilino','a2@ejemplo.test','residente'),
  (pg_temp.c1(),'53','Presidente Ejemplo','a4@ejemplo.test','propietario'), (pg_temp.c1(),'20','Secretaria Ejemplo','a5@ejemplo.test','propietario'), (pg_temp.c1(),'40','Dueño 40','a9@ejemplo.test','propietario');
insert into public.inscripciones(user_id, condominio_id, rol, unidad, presidente, comite, secretario) values
  (pg_temp.id('a1'), pg_temp.c1(), 'residente', '12', false, false, false), (pg_temp.id('a2'), pg_temp.c1(), 'residente', '12', false, false, false),
  (pg_temp.id('a4'), pg_temp.c1(), 'administrador', null, true, false, false), (pg_temp.id('a4'), pg_temp.c1(), 'residente', '53', false, false, false),
  (pg_temp.id('a5'), pg_temp.c1(), 'residente', '20', false, true, true), (pg_temp.id('a6'), pg_temp.c1(), 'administrador', null, false, false, false),
  (pg_temp.id('a7'), pg_temp.c1(), 'vigilante', null, false, false, false), (pg_temp.id('a8'), pg_temp.c1(), 'residente', '80', false, true, false), (pg_temp.id('a9'), pg_temp.c1(), 'residente', '40', false, false, false),
  (pg_temp.id('a3'), '10000000-0000-0000-0000-000000000002', 'administrador', null, true, false, false);
insert into public.cobranza_reglas(condominio_id, recargo_tipo, recargo_valor, dias_gracia, recargo_mes_siguiente_desde, bloqueo_ordinarias_desde, bloqueo_extraordinarias_desde, bloqueo_fondo_desde, bloqueo_fondo_segunda_desde, bloqueo_ordinarias_meses)
  values (pg_temp.c1(), 'fijo_unico', 200, 30, '2026-11-01', '2026-01-01', '2026-01-01', '2026-11-09', '2027-01-01', 2);
select pg_temp.debe('12', 4, 2000), pg_temp.debe('20', 3, 0), pg_temp.debe('30', 3, 0), pg_temp.debe('40', 3, 0), pg_temp.debe('53', 2, 0), pg_temp.debe('60', 7, 0), pg_temp.debe('70', 3, 0);
insert into public.tags_acceso(condominio_id, unidad) values (pg_temp.c1(), '12');
select pg_temp.hoy('2027-01-05'), public.fn_sincronizar_tags_unidad(pg_temp.c1(), '12');

-- 1. Pedir
select pg_temp.di('la casa con adeudo está bloqueada y su tag suspendido', pg_temp.bloq('12') and (select estado = 'suspendido' from public.tags_acceso where unidad = '12'));
select pg_temp.como('a2');
select pg_temp.di('el inquilino no puede pedirlo', pg_temp.falla('select pg_temp.pide(''12'', 6, 10)') like 'Solo el propietario%');
select pg_temp.di('el inquilino solo sabe que lo pide el propietario', public.mi_convenio(pg_temp.c1(), '12') = '{"propietario": false}');
select pg_temp.como('a1');
select pg_temp.di('el adeudo sale desglosado: cuotas, recargos y fondo', (select o->>'adeudo' = '6600' and o->>'cuotas' = '3800' and o->>'recargos' = '800' and o->>'fondo' = '2000' and o->>'vencidas' = '5' from (select public.mi_convenio(pg_temp.c1(), '12')->'opciones' o) x));
select pg_temp.di('más de 8 pagos no se puede', pg_temp.falla('select pg_temp.pide(''12'', 9, 10)') like 'El máximo es de 8%');
select pg_temp.di('un adeudo distinto del que vio no se firma', pg_temp.falla('select pg_temp.pide(''12'', 6, 10, 6000)') like 'Tu adeudo cambió%' and (pg_temp.conv('12')).id is null);
select pg_temp.di('sin firma no se envía', pg_temp.falla('select public.solicitar_convenio(pg_temp.c1(), ''12'', 6, 10, 6600, null, null, null)') = 'Falta tu firma.');
select pg_temp.di('no puede pedir el de otra casa', pg_temp.falla('select pg_temp.pide(''30'', 6, 10)') like 'Solo el propietario%');
select pg_temp.pide('12', 6, 10);
select pg_temp.di('queda pedido con 6 pagos de $1,100, del 10 ene al 10 jun', (select count(*) = 6 and min(monto) = 1100 and max(monto) = 1100 and min(vence) = '2027-01-10' and max(vence) = '2027-06-10' from public.convenio_pagos));
select pg_temp.di('el texto firmado lleva monto, fechas y huella', (select texto like '%$6,600.00%' and texto like '%10 de junio de 2027%' and texto like '%Laura Ejemplo%' and length(texto_hash) = 64 from pg_temp.conv('12')));
select pg_temp.di('pedirlo no quita el bloqueo', pg_temp.bloq('12'));
select pg_temp.di('no se puede pedir dos veces', pg_temp.falla('select pg_temp.pide(''12'', 6, 10)') = 'La casa ya tiene un convenio abierto.');
select pg_temp.di('le avisa al Presidente y no a otros', (select count(*) = 1 and bool_and(user_id = pg_temp.id('a4')) from public.notificaciones where titulo = 'Convenio por autorizar'));

-- 2. Quién ve y quién autoriza
select pg_temp.di('la casa no se autoriza sola', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''12'')).id, ''autorizar'')') like 'Nadie resuelve%');
select pg_temp.como('a6');
select pg_temp.di('un administrador que no es Presidente lo ve, pero no autoriza', public.convenio_detalle((pg_temp.conv('12')).id) is not null and pg_temp.falla('select pg_temp.decide((pg_temp.conv(''12'')).id, ''autorizar'')') like 'Solo el Presidente%');
select pg_temp.como('a5');
select pg_temp.di('la Secretaria no ve los de otras casas', public.convenio_detalle((pg_temp.conv('12')).id) is null and (select count(*) = 0 from public.convenios_lista(pg_temp.c1())));
select pg_temp.como('a7');
select pg_temp.di('la caseta no ve convenios', public.convenio_detalle((pg_temp.conv('12')).id) is null and pg_temp.falla('select public.convenios_lista(pg_temp.c1())') = 'No autorizado');
select pg_temp.como('a8');
select pg_temp.di('el comité no ve convenios', public.convenio_detalle((pg_temp.conv('12')).id) is null and pg_temp.falla('select public.convenios_lista(pg_temp.c1())') = 'No autorizado');
select pg_temp.como('a3');
select pg_temp.di('el Presidente de otro condominio no ve ni autoriza', public.convenio_detalle((pg_temp.conv('12')).id) is null and pg_temp.falla('select pg_temp.decide((pg_temp.conv(''12'')).id, ''autorizar'')') = 'Convenio no encontrado');
select pg_temp.como('a1');
set role authenticated;
select pg_temp.di('las tablas no se leen ni se escriben directo', pg_temp.falla('select * from public.convenios_pago') like 'permission denied%' and pg_temp.falla('update public.convenio_pagos set monto = 1') like 'permission denied%' and pg_temp.falla('select private.convenio_autorizar(null, null, null)') like 'permission denied%');
reset role; set role anon;
select pg_temp.di('sin cuenta no se puede llamar nada', pg_temp.falla('select public.mi_convenio(null, null)') like 'permission denied%');
reset role;

-- 3. Autorizar y primer pago
select pg_temp.como('a4');
select pg_temp.di('el Presidente autoriza', pg_temp.decide((pg_temp.conv('12')).id, 'autorizar') = 'autorizado');
select pg_temp.di('autorizar no quita el bloqueo (regla 1)', pg_temp.bloq('12') and pg_temp.sit((pg_temp.conv('12')).id) = 'por_primer_pago');
select pg_temp.di('el aviso llega al propietario y no al inquilino', (select count(*) = 1 and bool_and(user_id = pg_temp.id('a1')) from public.notificaciones where titulo = 'Convenio autorizado'));
select pg_temp.paga((pg_temp.conv('12')).id, 1000);
select pg_temp.di('un pago incompleto no libera', pg_temp.bloq('12') and (pg_temp.conv('12')).liberado_en is null);
select pg_temp.paga((pg_temp.conv('12')).id, 100);
select pg_temp.di('al completarse el primer pago se quita el bloqueo de cuotas y de fondo', not pg_temp.bloq('12') and (pg_temp.conv('12')).liberado_en is not null and pg_temp.sit((pg_temp.conv('12')).id) = 'al_corriente');
select pg_temp.di('avisa que sus servicios están activos', pg_temp.avisos((pg_temp.conv('12')).id, 'liberado') = 1);
select private.convenios_diario();
select pg_temp.di('el tag vuelve a estar activo', (select estado = 'activo' from public.tags_acceso where unidad = '12'));
select private.aplicar_recargos_core(pg_temp.c1());
select pg_temp.di('sus cuotas no suman recargos nuevos y el total firmado no cambia', (select sum(monto + recargo) = 6600 from public.cuotas where unidad = '12'));

-- 4. Recordatorio, atraso, espera y regreso del bloqueo (regla 3)
select pg_temp.hoy('2027-02-06'), private.convenios_diario();
select pg_temp.di('no recuerda antes de tres días', pg_temp.avisos((pg_temp.conv('12')).id, 'previo-2') = 0);
select pg_temp.hoy('2027-02-07'), private.convenios_diario(), private.convenios_diario();
select pg_temp.di('recuerda una sola vez tres días antes', pg_temp.avisos((pg_temp.conv('12')).id, 'previo-2') = 1);
select pg_temp.hoy('2027-02-10'), private.convenios_diario();
select pg_temp.di('el día del pago todavía no hay atraso', pg_temp.sit((pg_temp.conv('12')).id) = 'al_corriente' and pg_temp.avisos((pg_temp.conv('12')).id, 'atraso%') = 0);
select pg_temp.hoy('2027-02-11'), private.convenios_diario();
select pg_temp.di('al día siguiente avisa el atraso con la fecha límite', (select cuerpo like '%$1,100.00%10 de febrero%hasta el 15 de febrero de 2027%' from public.convenio_avisos where clave = 'atraso-2') and not pg_temp.bloq('12'));
select pg_temp.hoy('2027-02-15'), private.convenios_diario();
select pg_temp.di('el último día de espera sigue libre', not pg_temp.bloq('12') and (pg_temp.conv('12')).estado = 'autorizado');
select pg_temp.hoy('2027-02-16');
select pg_temp.di('al día siguiente el bloqueo regresa sin esperar a nadie', pg_temp.bloq('12') and pg_temp.sit((pg_temp.conv('12')).id) = 'vencido');
insert into public.avisos_pago(condominio_id, unidad, monto) values (pg_temp.c1(), '12', 1100);
select private.convenios_diario();
select pg_temp.di('un pago avisado detiene el bloqueo mientras se revisa', not pg_temp.bloq('12') and pg_temp.sit((pg_temp.conv('12')).id) = 'en_revision' and (pg_temp.conv('12')).estado = 'autorizado');
update public.avisos_pago set estado = 'aprobado'; select pg_temp.paga((pg_temp.conv('12')).id, 1100), private.convenios_diario();
select pg_temp.di('registrado el pago, sigue al corriente', not pg_temp.bloq('12') and pg_temp.sit((pg_temp.conv('12')).id) = 'al_corriente');
select pg_temp.di('lleva 2 de 6 pagos', private.convenio_json((pg_temp.conv('12')).id)->>'pagos_hechos' = '2');

-- 5. Cuota nueva sin pagar (regla 4)
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo, periodo) values (pg_temp.c1(), '12', 'Mantenimiento febrero 2027', 1250, '2027-02-28', 'ordinaria', '2027-02-01');
select pg_temp.hoy('2027-03-01'), private.convenios_diario();
select pg_temp.di('avisa que falta la cuota nueva', not pg_temp.bloq('12') and (select cuerpo like '%febrero 2027%$1,250.00%5 de marzo de 2027%' from public.convenio_avisos where clave like 'cuota-%'));
select pg_temp.hoy('2027-03-06'), private.convenios_diario();
select pg_temp.di('pasados los días de espera se incumple y vuelve el bloqueo', (pg_temp.conv('12')).estado = 'incumplido' and pg_temp.bloq('12') and (select estado = 'suspendido' from public.tags_acceso where unidad = '12'));
-- La fecha simulada no mueve now(): se pone a mano la del incumplimiento
update public.convenios_pago set incumplido_en = private.hoy_mx() + time '12:00' where unidad = '12';
select pg_temp.di('avisa a la casa y a Administración', pg_temp.avisos((pg_temp.conv('12')).id, 'incumplido%') = 1 and exists (select 1 from public.notificaciones where titulo = 'Convenio incumplido' and user_id = pg_temp.id('a6')));

-- 6. Reactivar y convenio nuevo (regla 7)
select pg_temp.di('no se reactiva si falta dinero', pg_temp.falla('select public.reactivar_convenio((pg_temp.conv(''12'')).id, ''Se registró tarde'')') like 'Todavía faltan $1,250.00%');
select pg_temp.como('a1');
select pg_temp.di('no pide otro sin pagar lo atrasado', pg_temp.falla('select pg_temp.pide(''12'', 4, 20)') like 'Para pedir otro convenio primero se paga lo atrasado del anterior: $1,250.00%');
update public.cuotas set estado = 'pagada', monto_pagado = 1250 where concepto = 'Mantenimiento febrero 2027';
select pg_temp.como('a4');
begin; select public.reactivar_convenio((pg_temp.conv('12')).id, 'El pago se hizo a tiempo y se registró tarde');
select pg_temp.di('con el pago registrado, el Presidente lo reactiva', (pg_temp.conv('12')).estado = 'autorizado' and not pg_temp.bloq('12')); rollback;
select pg_temp.como('a1');
select pg_temp.pide('12', 4, 20);
select pg_temp.di('pagado lo atrasado, pide uno nuevo por lo que falta', (select estado = 'solicitado' and adeudo = 4400 from pg_temp.conv('12')));
select pg_temp.como('a4');
select pg_temp.decide((pg_temp.conv('12')).id, 'autorizar'); select pg_temp.paga((pg_temp.conv('12')).id, 1100);
select pg_temp.hoy('2027-05-01'), private.convenios_diario(); update public.convenios_pago set incumplido_en = now() where incumplido_en is not null;
select pg_temp.como('a1');
select pg_temp.di('después de un segundo incumplimiento ya no hay otro', (select count(*) = 2 from public.convenios_pago where unidad = '12' and estado = 'incumplido') and pg_temp.falla('select pg_temp.pide(''12'', 4, 20)') like 'La casa ya usó el convenio nuevo%');
update public.convenios_pago set incumplido_en = now() - interval '13 months' where unidad = '12';
select pg_temp.di('pasado el año puede volver a pedir', private.convenio_impedimento(pg_temp.c1(), '12') is null);

-- 7. Seis o más cuotas: confirmación legal (regla 6), y papel firmado de casas sin cuenta
select pg_temp.hoy('2027-01-05'), pg_temp.como('a4');
select public.capturar_convenio(pg_temp.c1(), '60', 8, 15, null, null, 'Dueña de la 60', 'casa60@ejemplo.test');
select pg_temp.di('capturado sin papel no se autoriza', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''60'')).id, ''autorizar'', null, null, null, ''Lic. Ejemplo, 4 de enero'')') like 'Falta subir el convenio firmado%');
select pg_temp.di('un papel de otra carpeta no se acepta', pg_temp.falla('select public.adjuntar_papel_convenio((pg_temp.conv(''60'')).id, ''10000000-0000-0000-0000-000000000002/convenios/00000000-0000-0000-0000-000000000000.pdf'')') = 'Archivo no válido.');
select public.adjuntar_papel_convenio((pg_temp.conv('60')).id, pg_temp.c1() || '/convenios/00000000-0000-0000-0000-000000000000.pdf');
select pg_temp.di('con 7 cuotas vencidas pide la confirmación legal', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''60'')).id, ''autorizar'')') like 'La casa tiene 7 cuotas vencidas%');
select pg_temp.decide((pg_temp.conv('60')).id, 'autorizar', null, null, null, 'Lic. Ejemplo, 4 de enero');
select pg_temp.di('con papel y confirmación queda autorizado', (select estado = 'autorizado' and revision_legal like 'Lic.%' from pg_temp.conv('60')));
select pg_temp.di('la casa sin cuenta tiene un correo por enviar', (select count(*) = 1 from public.convenio_avisos a join public.convenios_pago c on c.id = a.convenio_id where c.unidad = '60' and a.correo_en is null and c.correo = 'casa60@ejemplo.test'));
insert into storage.objects(bucket_id, name) values ('evidencias', pg_temp.c1() || '/convenios/00000000-0000-0000-0000-000000000000.pdf');
set role authenticated;
select pg_temp.di('el papel firmado lo abre el Presidente', (select count(*) = 1 from storage.objects));
select pg_temp.como('a7'); select pg_temp.di('el papel firmado no lo abre la caseta', (select count(*) = 0 from storage.objects));
select pg_temp.como('a8'); select pg_temp.di('ni el comité', (select count(*) = 0 from storage.objects));
reset role; select pg_temp.como('a4');
select pg_temp.hoy('2027-01-21'), private.convenios_diario();
select pg_temp.di('sin primer pago se cancela y no cuenta como incumplimiento', (select estado = 'cancelado' from pg_temp.conv('60')) and private.convenio_impedimento(pg_temp.c1(), '60') is null and pg_temp.bloq('60'));
select pg_temp.hoy('2027-01-05');

-- 8. Acuerdo que ya existe en papel, y plazo con acuerdo de Asamblea (regla 2)
select pg_temp.di('el calendario debe sumar el adeudo: no hay descuentos (regla 5)', pg_temp.falla($q$select public.capturar_convenio(pg_temp.c1(), '30', null, null, '[{"vence":"2027-01-31","monto":1000},{"vence":"2027-02-28","monto":2000}]', null, 'Dueño 30', null)$q$) like 'Los pagos suman $3,000.00 y el adeudo es de $3,450.00%');
select public.capturar_convenio(pg_temp.c1(), '30', null, null, '[{"vence":"2027-02-28","monto":2450},{"vence":"2027-01-31","monto":1000}]', null, 'Dueño 30', null);
select pg_temp.di('un acuerdo en papel se captura con sus fechas y montos', (select string_agg(vence || '=' || monto, ',' order by numero) = '2027-01-31=1000,2027-02-28=2450' from public.convenio_pagos where convenio_id = (pg_temp.conv('30')).id));
select pg_temp.di('12 pagos sin acuerdo de Asamblea no', pg_temp.falla($q$select public.capturar_convenio(pg_temp.c1(), '70', 12, 10, null, null, 'Dueño 70', null)$q$) like 'El máximo es de 8%');
select public.capturar_convenio(pg_temp.c1(), '70', 12, 10, null, 'Asamblea del 15 de marzo, acuerdo 4', 'Dueño 70', null);
select pg_temp.di('12 pagos con acuerdo sí, y el último absorbe los centavos', (select count(*) = 12 and sum(monto) = 3450 from public.convenio_pagos where convenio_id = (pg_temp.conv('70')).id));

-- 9. Contrapropuesta, rechazo y calendario recorrido
select pg_temp.como('a9'); select pg_temp.pide('40', 8, 10);
select pg_temp.como('a4');
select pg_temp.decide((pg_temp.conv('40')).id, 'proponer', 'El plazo es largo para este monto', 3, 15);
select pg_temp.di('la contrapropuesta espera a la casa', (pg_temp.conv('40')).estado = 'contrapropuesta' and pg_temp.bloq('40'));
select pg_temp.como('a9');
select pg_temp.di('sin firmar no la acepta', pg_temp.falla('select public.responder_convenio((pg_temp.conv(''40'')).id, true, null, null, null)') = 'Falta tu firma.');
select public.responder_convenio((pg_temp.conv('40')).id, true, pg_temp.firma(), '1.1.1.1', 'prueba');
select pg_temp.di('al firmarla queda autorizada con el plan nuevo', (select estado = 'autorizado' and num_pagos = 3 and texto like '%$1,150.00%15 de marzo de 2027%' and autorizado_por = pg_temp.id('a4') from pg_temp.conv('40')));
select pg_temp.di('la casa ya no puede cancelar uno autorizado', pg_temp.falla('select public.cancelar_convenio((pg_temp.conv(''40'')).id, null)') like 'Un convenio autorizado solo%');
select pg_temp.como('a4'); select public.cancelar_convenio((pg_temp.conv('40')).id, 'Se capturó por error');
select pg_temp.como('a9'); select pg_temp.pide('40', 3, 10);
select pg_temp.como('a4'); select pg_temp.hoy('2027-02-12');
insert into public.cuotas(id, condominio_id, unidad, concepto, monto, vence, tipo, periodo) values ('40000000-0000-0000-0000-000000000001', pg_temp.c1(), '40', 'Mantenimiento enero 2027', 1250, '2027-01-28', 'ordinaria', '2027-01-01');
select pg_temp.di('si mientras tanto venció otra cuota, no se autoriza', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''40'')).id, ''autorizar'')') like 'Después de firmarse venció otra cuota por $1,250.00%');
update public.cuotas set estado = 'pagada', monto_pagado = 1250 where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.decide((pg_temp.conv('40')).id, 'autorizar');
select pg_temp.di('autorizado después de la primera fecha, el calendario se recorre', (select min(vence) = '2027-03-10' and max(vence) = '2027-05-10' from public.convenio_pagos where convenio_id = (pg_temp.conv('40')).id));
select pg_temp.paga((pg_temp.conv('40')).id, 3450);
select pg_temp.di('al pagar todo queda cumplido', (pg_temp.conv('40')).estado = 'cumplido' and not pg_temp.bloq('40'));

-- 10. La casa del Presidente la resuelve la Secretaria (regla 8)
select pg_temp.hoy('2027-01-05'); select pg_temp.pide('53', 2, 10);
select pg_temp.di('el Presidente no autoriza el suyo', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''53'')).id, ''autorizar'')') like 'Nadie resuelve%');
select pg_temp.di('el aviso le llega a la Secretaria', (select count(*) = 1 from public.notificaciones where user_id = pg_temp.id('a5') and url = '/residente/convenio/secretario'));
select pg_temp.como('a6');
select pg_temp.di('otro administrador tampoco lo autoriza', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''53'')).id, ''autorizar'')') like 'El convenio de la casa del Presidente%');
select pg_temp.como('a5');
select pg_temp.di('la Secretaria lo ve y lo autoriza', (select count(*) = 1 from public.convenios_lista(pg_temp.c1())) and pg_temp.decide((pg_temp.conv('53')).id, 'autorizar') = 'autorizado' and (pg_temp.conv('53')).autorizado_como = 'Secretario');
select pg_temp.pide('20', 3, 10);
select pg_temp.di('la Secretaria no autoriza el suyo', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''20'')).id, ''autorizar'')') like 'Nadie resuelve%');
select pg_temp.como('a4');
select pg_temp.di('ese lo resuelve el Presidente, que lo rechaza con motivo', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''20'')).id, ''rechazar'')') = 'Escribe el motivo del rechazo.' and pg_temp.decide((pg_temp.conv('20')).id, 'rechazar', 'Falta aclarar un pago') = 'rechazado');
select pg_temp.como('a6');
select pg_temp.di('un administrador no se nombra Secretario', pg_temp.falla('update public.inscripciones set secretario = true where user_id = pg_temp.id(''a6'')') = 'Solo el superadministrador puede nombrar al Secretario');

-- 11. La marca manual de hoy
select pg_temp.como(null); update public.unidades set convenio_pago = true, convenio_fondo = true where numero = '20';
select pg_temp.di('sin fecha, la marca vale como hoy', not pg_temp.bloq('20'));
update public.cobranza_reglas set convenio_marca_hasta = '2027-01-31'; select pg_temp.hoy('2027-01-31');
select pg_temp.di('la casa libre por la marca puede pedir su convenio y ve hasta cuándo vale', (select o->>'restringe' = 'true' and o->>'impedimento' is null and o->>'marca_hasta' = '2027-01-31' from private.convenio_opciones(pg_temp.c1(), '20') o));
select pg_temp.di('el último día todavía vale', not pg_temp.bloq('20'));
select pg_temp.hoy('2027-02-01');
select pg_temp.di('después ya no', pg_temp.bloq('20'));
update public.cobranza_reglas set convenio_marca_hasta = null; select pg_temp.hoy('2027-01-05');
select pg_temp.como('a5'); select pg_temp.pide('20', 3, 10); select pg_temp.como('a4'); select pg_temp.decide((pg_temp.conv('20')).id, 'autorizar');
select pg_temp.paga((pg_temp.conv('20')).id, 1150);
select pg_temp.di('al empezar un convenio formal se apaga la marca', (select not convenio_pago and not convenio_fondo from public.unidades where numero = '20') and not pg_temp.bloq('20'));

-- 12. Un condominio sin reglas usa las de fábrica y una falla no impide cobrar
select pg_temp.di('sin fila de reglas: 8 pagos, 5 días, 6 cuotas', (select o->>'max' = '8' and o->>'espera' = '5' and o->>'revision' = '6' from (select private.convenio_opciones('10000000-0000-0000-0000-000000000002', '1') o) x));
begin; alter table public.convenio_avisos rename to roto; update public.cuotas set estado = 'pagada', monto_pagado = monto + recargo where unidad = '20';
select pg_temp.di('si el seguimiento falla, el pago se registra', (select bool_and(estado = 'pagada') from public.cuotas where unidad = '20')); rollback;
begin; alter table public.convenio_pagos rename to roto; update public.cuotas set estado = 'pagada', monto_pagado = monto + recargo where unidad = '20';
select pg_temp.di('si el cálculo falla, el pago también se registra, con todo y tags', (select bool_and(estado = 'pagada') from public.cuotas where unidad = '20')); rollback;

-- 13. Casos que encontró la segunda revisión
create function pg_temp.nuevo(u text, n int, pagos int) returns uuid language plpgsql as $$ declare v uuid; begin
  insert into public.unidades(condominio_id, numero, propietario) values (pg_temp.c1(), u, 'Dueño ' || u); perform pg_temp.debe(u, n, 0); perform pg_temp.como('a4');
  v := public.capturar_convenio(pg_temp.c1(), u, pagos, 10, null, null, 'Dueño ' || u, null);
  perform public.adjuntar_papel_convenio(v, pg_temp.c1() || '/convenios/00000000-0000-0000-0000-000000000001.pdf'); perform pg_temp.decide(v, 'autorizar'); return v; end $$;
select pg_temp.hoy('2027-01-05'), pg_temp.nuevo('101', 3, 3);
update public.cuotas set recargo = 0, recargo_condonado = true where unidad = '101'; update public.cuotas set estado = 'cancelada' where id = (select id from public.cuotas where unidad = '101' limit 1);
select private.convenios_diario();
select pg_temp.di('condonar o cancelar cuotas no cuenta como primer pago', (pg_temp.conv('101')).liberado_en is null and pg_temp.bloq('101'));
select pg_temp.nuevo('102', 3, 3); select pg_temp.paga((pg_temp.conv('102')).id, 1150); update public.cuotas set recargo = 400 where id = (select id from public.cuotas where unidad = '102' and estado <> 'pagada' order by vence limit 1);
select pg_temp.paga((pg_temp.conv('102')).id, 2300);
select pg_temp.di('un recargo puesto después de firmar no deja el convenio abierto para siempre', (pg_temp.conv('102')).estado = 'cumplido' and (select sum(monto + recargo - monto_pagado) = 200 from public.cuotas where unidad = '102'));
select pg_temp.nuevo('103', 3, 3); select pg_temp.paga((pg_temp.conv('103')).id, 2300); select pg_temp.hoy('2027-03-16');
select pg_temp.di('aunque solo deba una cuota, quien no cumplió queda bloqueado', pg_temp.bloq('103') and (select meses_adeudo = 1 from private.bloqueo_unidad(pg_temp.c1(), '103')));
select private.convenios_diario(); update public.convenios_pago set incumplido_en = private.hoy_mx() + time '12:00' where unidad = '103' and incumplido_en is not null;
select pg_temp.di('y sigue bloqueado después de marcarse el incumplimiento', (pg_temp.conv('103')).estado = 'incumplido' and pg_temp.bloq('103'));
select pg_temp.paga((pg_temp.conv('103')).id, 1150);
select pg_temp.di('al pagar todo queda libre aunque no haya cumplido', not pg_temp.bloq('103') and private.convenio_json((pg_temp.conv('103')).id)->>'bloqueada' = 'false');
select pg_temp.hoy('2027-01-05'), pg_temp.nuevo('104', 3, 3); insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo) values (pg_temp.c1(), '104', 'Extraordinaria', 500, '2027-01-02', 'extraordinaria');
select pg_temp.hoy('2027-01-08'), private.convenios_diario();
select pg_temp.di('una cuota nueva sin pagar no cancela el convenio antes de su primera fecha', (pg_temp.conv('104')).estado = 'autorizado' and pg_temp.sit((pg_temp.conv('104')).id) = 'por_primer_pago');
select pg_temp.hoy('2027-01-05'), pg_temp.nuevo('105', 3, 3); select pg_temp.paga((pg_temp.conv('105')).id, 3450); update public.cuotas set estado = 'pendiente', monto_pagado = 0 where id = (select id from public.cuotas where unidad = '105' order by vence desc limit 1);
select public.reactivar_convenio((pg_temp.conv('105')).id, 'Se quitó un pago aplicado a otra casa');
select pg_temp.di('uno cumplido se reabre si el último pago se quitó', (pg_temp.conv('105')).estado = 'autorizado' and not pg_temp.bloq('105'));
select pg_temp.nuevo('106', 3, 3); update public.convenios_pago set estado = 'incumplido', incumplido_en = now() - interval '3 months', creado_en = now() - interval '6 months' where unidad = '106'; update public.cuotas set estado = 'pagada', monto_pagado = 1150 where unidad = '106'; select pg_temp.debe('106', 3, 0);
insert into public.convenios_pago(condominio_id, unidad, estado, adeudo, num_pagos, dias_espera, texto, texto_hash, creado_en, cumplido_en) values (pg_temp.c1(), '106', 'cumplido', 1, 1, 5, '', '', now() - interval '2 months', now());
select pg_temp.di('el convenio nuevo del año se usa una vez, aunque se haya cumplido', private.convenio_impedimento(pg_temp.c1(), '106') like 'La casa ya usó%');
select pg_temp.como('a6');
select pg_temp.di('un administrador no se pasa el nombramiento de Secretario ni el de Presidente', pg_temp.falla('update public.inscripciones set user_id = pg_temp.id(''a6'') where secretario') like 'Solo el superadministrador%' and pg_temp.falla('update public.inscripciones set user_id = pg_temp.id(''a6'') where presidente and condominio_id = pg_temp.c1()') like 'Solo el superadministrador%');
select pg_temp.como('a4'); update public.convenios_pago set estado = 'solicitado' where unidad = '53'; update public.inscripciones set estado = 'revocado' where unidad = '53'; delete from public.contactos_unidad where unidad = '53';
select pg_temp.di('el Presidente no autoriza el suyo ni quitándose de su casa', pg_temp.falla('select pg_temp.decide((pg_temp.conv(''53'')).id, ''autorizar'')') like 'Nadie resuelve%');
