-- Tres condominios inventados. Solo el primero tiene el envío programado para hoy.
create function pg_temp.c(n int) returns uuid language sql immutable as $$ select ('10000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000a' || n)::uuid $$;
insert into auth.users(id, email) select pg_temp.u(n), 'a' || n || '@ejemplo.test' from generate_series(1, 9) n;
insert into public.perfiles(id, nombre, correo) select id, 'Persona', email from auth.users on conflict (id) do update set correo = excluded.correo;
insert into public.condominios(id, nombre) values (pg_temp.c(1), 'Los Encinos'), (pg_temp.c(2), 'Sin programar'), (pg_temp.c(3), 'Programado para mañana');
insert into public.unidades(condominio_id, numero, propietario) select pg_temp.c(1), g::text, 'Dueño ' || g from generate_series(1, 10) g;
insert into public.unidades(condominio_id, numero) values (pg_temp.c(2), '1'), (pg_temp.c(3), '1');
update public.unidades set convenio_fondo = true where numero = '3';
insert into public.cobranza_reglas(condominio_id, bloqueo_ordinarias_desde, bloqueo_fondo_desde, bloqueo_fondo_segunda_desde, recordatorio_fondo_el)
  select pg_temp.c(n), '2026-01-01', private.hoy_mx() - 30, private.hoy_mx() + 5, case n when 1 then private.hoy_mx() when 3 then private.hoy_mx() + 1 end from generate_series(1, 3) n;
-- 1: segunda mitad. 2: todo el fondo, ya bloqueada. 3: con convenio. 4: ya pagó. 5: avisada hace 3 días. 6: sin correo ni cuenta.
-- 7: avisada hace 8 días. 8: solo debe mantenimiento. 9: avisada hace 2 días, pero de mantenimiento. 10: pagó una parte.
insert into public.cuotas(condominio_id, unidad, concepto, monto, monto_pagado, vence, tipo, estado)
  select pg_temp.c(1), x.u, 'Fondo de reserva', x.m, x.p, private.hoy_mx() + 4, 'fondo_reserva', x.e
  from (values ('1',1000,0,'pendiente'),('2',2000,0,'vencida'),('3',1000,0,'pendiente'),('4',1000,1000,'pagada'),('5',1000,0,'pendiente'),('6',1000,0,'pendiente'),('7',1000,0,'pendiente'),('9',1000,0,'pendiente'),('10',1000,400,'pendiente')) x(u, m, p, e);
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo, periodo) values (pg_temp.c(1), '8', 'Mantenimiento', 950, private.hoy_mx() - 60, 'ordinaria', private.hoy_mx() - 70);
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo) select pg_temp.c(n), '1', 'Fondo de reserva', 1000, private.hoy_mx() + 4, 'fondo_reserva' from generate_series(2, 3) n;
insert into public.envios_recordatorio_fondo(condominio_id, unidad, conceptos, creado_en) values (pg_temp.c(1), '5', '{fondo}', now() - interval '3 days'), (pg_temp.c(1), '7', '{fondo}', now() - interval '8 days'), (pg_temp.c(1), '9', '{ordinaria}', now() - interval '2 days');
insert into public.contactos_unidad(condominio_id, unidad, nombre, correo) select pg_temp.c(1), g::text, 'Vecino ' || g, 'casa' || g || '@ejemplo.test' from generate_series(1, 10) g where g <> 6;
insert into public.contactos_unidad(condominio_id, unidad, nombre, correo) values (pg_temp.c(1), '1', 'Repetido', ' CASA1@ejemplo.test '), (pg_temp.c(1), '2', 'Inquilino', 'inquilino2@ejemplo.test'), (pg_temp.c(2), '1', 'Otro', 'otro@ejemplo.test'), (pg_temp.c(3), '1', 'Otro', 'manana@ejemplo.test');
insert into public.inscripciones(id, user_id, condominio_id, rol, unidad) values
  ('20000000-0000-0000-0000-000000000001', pg_temp.u(1), pg_temp.c(1), 'administrador', null), (gen_random_uuid(), pg_temp.u(2), pg_temp.c(1), 'residente', '1'),
  (gen_random_uuid(), pg_temp.u(3), pg_temp.c(1), 'residente', '1'), (gen_random_uuid(), pg_temp.u(4), pg_temp.c(1), 'residente', '4'), (gen_random_uuid(), pg_temp.u(5), pg_temp.c(1), 'residente', '2');
