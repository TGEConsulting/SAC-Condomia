-- Apartados de la Mesa Directiva, después de la migración
begin;
create function pg_temp.mesa(p int, area text, dias int, cond text default 'c1', extra text default '') returns text language sql as $$
  select public.como(p, format('insert into public.reservaciones(condominio_id, residente_id, area, fecha, horario, estado, mesa_directiva, motivo%s) values (%L, %L, %L, private.hoy_mx() + %s, %L, %L, true, %L%s)',
    split_part(extra, '|', 1), '00000000-0000-0000-0000-0000000000' || cond, '00000000-0000-0000-0000-00000000000' || p, area, dias, '10:00–12:00', 'aprobada', '  Junta   informativa ', split_part(extra, '|', 2))) $$;
create function pg_temp.pide(p int, area text, dias int, firma text) returns text language sql as $$
  select public.como(p, format('insert into public.reservaciones(condominio_id, residente_id, area, fecha, reglamento_firma) values (%L, %L, %L, private.hoy_mx() + %s, %L)',
    '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000' || p, area, dias, firma)) $$;

select di('un vecino no puede', pg_temp.mesa(3, 'Salón / Palapa', 20), 'sin permiso');
select di('el comité no puede', pg_temp.mesa(5, 'Salón / Palapa', 20), 'sin permiso');
select di('el vigilante no puede', pg_temp.mesa(6, 'Salón / Palapa', 20), 'sin permiso');
select di('el administrador de otro condominio no puede', pg_temp.mesa(7, 'Salón / Palapa', 20), 'sin permiso');
select di('un vecino tampoco, como solicitud con la marca', public.como(3, $q$insert into public.reservaciones(condominio_id, residente_id, area, fecha, mesa_directiva) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000003','Asador',private.hoy_mx()+20,true)$q$), 'sin permiso');
select di('una administradora no puede apartar a nombre de otra persona', public.como(2, $q$insert into public.reservaciones(condominio_id, residente_id, area, fecha, estado, mesa_directiva) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000003','Asador',private.hoy_mx()+20,'aprobada',true)$q$), 'sin permiso');
select di('sin sesión no puede', (select case when has_table_privilege('anon', 'public.reservaciones', 'insert') and not exists (select 1 from pg_policies where tablename = 'reservaciones' and 'anon' = any(roles)) then 'sin permiso' else 'revisar' end), 'sin permiso');

select di('el Presidente aparta sin firmar', pg_temp.mesa(1, 'Salón / Palapa', 20), 'guardó 1');
select di('queda reservado, sin casa, cuota, reembolso ni firma', (select concat_ws(' ', estado, coalesce(unidad, 'sin casa'), coalesce(cuota_id::text, 'sin cuota'), reembolso, coalesce(reglamento_firma, 'sin firma'), motivo) from public.reservaciones), 'aprobada sin casa sin cuota 0 sin firma Junta informativa');
select di('no crea cuotas, saldos ni traspasos', (select (select count(*) from public.cuotas) || ' ' || (select count(*) from public.saldos_favor) || ' ' || (select count(*) from public.fondos_traspasos)), '0 0 0');
select di('no avisa a nadie', (select count(*)::text from public.notificaciones), '0');
select di('doble toque: no se duplica', pg_temp.mesa(1, 'Salón / Palapa', 20), 'guardó 0');
select di('otra administradora, mismo lugar y día', pg_temp.mesa(2, 'Salón / Palapa', 20), 'Esa fecha ya está reservada%');
select di('un vecino, mismo lugar y día', pg_temp.pide(4, 'Salón / Palapa', 20, 'Persona Cuatro'), 'Esa fecha ya está reservada%');
select di('el vecino ve la fecha y el horario, sin quién', public.como(4, $q$do $d$ declare r record; begin select * into strict r from public.fechas_reservadas('00000000-0000-0000-0000-0000000000c1', private.hoy_mx(), private.hoy_mx() + 30); if (r.area, r.horario, r.estado) is distinct from ('Salón / Palapa', '10:00–12:00', 'aprobada') then raise exception 'distinto: %', r; end if; end $d$$q$), 'guardó 0');
select di('el vecino no puede leer el renglón', public.como(4, $q$do $d$ begin if exists (select 1 from public.reservaciones) then raise exception 'lo ve'; end if; end $d$$q$), 'guardó 0');
select di('varias en el mismo mes y año', pg_temp.mesa(1, 'Salón / Palapa', 21) || ', ' || pg_temp.mesa(1, 'Salón / Palapa', 22), 'guardó 1, guardó 1');
select di('no gasta las reservaciones de su propia casa', pg_temp.pide(1, 'Salón / Palapa', 23, 'Persona Uno'), 'guardó 1');
select di('su reservación de vecino sí lleva cuota', (select string_agg(unidad || ' ' || monto, ', ') from public.cuotas), '1 3200%');
select di('fecha pasada', pg_temp.mesa(1, 'Asador', -1), 'La fecha no puede%');
select di('lugar que no existe', pg_temp.mesa(1, 'Alberca', 20), 'Ese lugar ya no está%');
select di('no acepta reembolso ni casa mandados a mano', pg_temp.mesa(2, 'Asador', 24, 'c1', ', reembolso, unidad|, 2000, ''4'''), 'guardó 1');
select di('  y quedan vacíos', (select reembolso || ' ' || coalesce(unidad, 'sin casa') from public.reservaciones where area = 'Asador'), '0 sin casa');
select di('no se le puede poner cuota o reembolso después', public.como(2, $q$update public.reservaciones set reembolso = 500 where area = 'Asador'$q$), '%reservaciones_mesa_sin_cobro%');
select di('no puede quedar en espera de depósito', public.como(2, $q$update public.reservaciones set estado = 'solicitada' where area = 'Asador'$q$), '%reservaciones_mesa_sin_cobro%');
select di('a la reservación de un vecino no se le puede poner la marca', public.como(2, $q$update public.reservaciones set mesa_directiva = true where unidad = '1'$q$), '%reservaciones_mesa_sin_cobro%');
select di('se puede cambiar de fecha', public.como(2, $q$update public.reservaciones set fecha = fecha + 1 where area = 'Asador'$q$), 'guardó 1');
delete from public.notificaciones;
select di('se puede cancelar', public.como(1, $q$update public.reservaciones set estado = 'cancelada' where mesa_directiva and fecha = private.hoy_mx() + 20$q$), 'guardó 1');
select di('  y al cancelarlo quien lo apartó no se avisa a nadie', (select count(*)::text from public.notificaciones), '0');
select di('  y el día queda libre para un vecino', pg_temp.pide(4, 'Salón / Palapa', 20, 'Persona Cuatro'), 'guardó 1');
delete from public.notificaciones; update public.reservaciones set fecha = private.hoy_mx() + 7, creado_en = now() - interval '1 day' where mesa_directiva and estado = 'aprobada' and area = 'Asador';
select di('el recordatorio de depósito no le llega', private.recordar_apartados()::text, '0');
select di('las cuotas siguen siendo solo de vecinos', (select count(*) || ' de ' || count(*) filter (where exists (select 1 from public.reservaciones r where r.cuota_id = c.id and not r.mesa_directiva)) from public.cuotas c), '2 de 2');
rollback;
