-- Lo que hacen hoy los vecinos. Se corre antes y después de la migración y debe dar lo mismo. No deja nada guardado.
begin;
create temp table v(orden serial, caso text, salio text);
create function pg_temp.pide(p int, area text, dias int, firma text) returns text language sql as $$
  select public.como(p, format('insert into public.reservaciones(condominio_id, residente_id, area, fecha, horario, reglamento_firma) values (%L, %L, %L, private.hoy_mx() + %s, %L, %L)',
    '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000' || p, area, dias, '14:00–18:00', firma)) $$;
insert into v(caso, salio) select 'vecino sin firma', pg_temp.pide(3, 'Salón / Palapa', 400, null);
insert into v(caso, salio) select 'vecino con firma', pg_temp.pide(3, 'Salón / Palapa', 400, 'Persona Tres');
insert into v(caso, salio) select 'doble toque', pg_temp.pide(3, 'Salón / Palapa', 400, 'Persona Tres');
insert into v(caso, salio) select 'otro vecino, mismo día', pg_temp.pide(4, 'Salón / Palapa', 400, 'Persona Cuatro');
insert into v(caso, salio) select 'segunda del mismo mes', pg_temp.pide(3, 'Asador', 400, null);
insert into v(caso, salio) select 'casa bloqueada', pg_temp.pide(8, 'Asador', 430, null);
insert into v(caso, salio) select 'vecino se aprueba solo', public.como(4, $q$insert into public.reservaciones(condominio_id, residente_id, area, fecha, estado) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000004','Asador',private.hoy_mx()+405,'aprobada')$q$);
insert into v(caso, salio) select 'aprueba la administradora', public.como(2, $q$update public.reservaciones set estado = 'aprobada' where unidad = '3'$q$);
insert into v(caso, salio) select 'cuota: ' || unidad, monto || ' ' || tipo || ' ' || fondo || ' ' || estado from public.cuotas;
insert into v(caso, salio) select 'reservación: ' || unidad, estado || ' · reembolso ' || reembolso || ' · firmó ' || coalesce(reglamento_firma, 'no') || ' · con cuota ' || (cuota_id is not null) from public.reservaciones;
insert into v(caso, salio) select 'aviso a ' || right(user_id::text, 1), titulo from public.notificaciones order by user_id, titulo;
select '     ' || caso || ': ' || salio from v order by orden;
rollback;
