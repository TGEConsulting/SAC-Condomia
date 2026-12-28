-- La caseta no llama a las casas de «Unidades bloqueadas», y a las demás sí aunque deban. Corre después de las casas y cuotas de convenios.sql.
update public.condominios set modulos = modulos || '{"interfon": true}' where id = pg_temp.c1();
insert into public.inscripciones(user_id, condominio_id, rol, unidad) select pg_temp.id(x[1]), pg_temp.c1(), 'residente', x[2] from (values (array['a2','70']), (array['a2','90'])) v(x) on conflict do nothing;
-- La lista de producción: base.sql de la voz solo trae una vacía
create or replace function public.unidades_bloqueadas_caseta(p_condominio uuid) returns setof text language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  return query select u.numero from public.unidades u cross join lateral private.bloqueo_unidad(p_condominio, u.numero) b
    where u.condominio_id = p_condominio and (b.por_morosidad or b.por_fondo) order by (case when u.numero ~ '^[0-9]+$' then u.numero::int end), u.numero;
end $$;
-- Llama como la caseta y contesta lo que pasó: «sí» o el aviso. La llamada se cancela para poder repetir.
create function pg_temp.llama(u text) returns text language plpgsql as $$ declare i uuid; antes text := current_setting('request.jwt.claim.sub', true); r text := 'sí'; begin
  perform pg_temp.como('a7');
  begin i := public.interfon_llamar(pg_temp.c1(), u, 'Persona Ejemplo', 'visita'); perform public.interfon_cerrar(i, true); exception when others then r := sqlerrm; end;
  perform set_config('request.jwt.claim.sub', coalesce(antes, ''), false); return r; end $$;
create function pg_temp.no(u text) returns boolean language sql as $$ select pg_temp.llama(u) like '%Unidades bloqueadas%no se le llama%' $$;
create function pg_temp.lista() returns text[] language plpgsql as $$ declare r text[]; begin perform pg_temp.como('a7'); select array_agg(x) into r from public.unidades_bloqueadas_caseta(pg_temp.c1()) x; return r; end $$;

select pg_temp.di('a una casa bloqueada no se le llama', pg_temp.bloq('12') and pg_temp.no('12'));
select pg_temp.di('a una casa sin adeudo sí', pg_temp.llama('90') = 'sí');
-- Dos meses son el mínimo de este condominio: con uno debe, pero no está bloqueada
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo, periodo) values (pg_temp.c1(), '80', 'Mantenimiento', 950, '2026-12-28', 'ordinaria', '2026-12-01');
select pg_temp.di('una casa que debe y no está bloqueada recibe llamadas', (select saldo_morosidad + meses_adeudo > 0 from private.bloqueo_unidad(pg_temp.c1(), '80')) and not pg_temp.bloq('80') and pg_temp.llama('80') = 'sí');
select pg_temp.hoy('2026-12-28');
insert into public.cuotas(condominio_id, unidad, concepto, monto, vence, tipo) values (pg_temp.c1(), '90', 'Fondo de reserva', 900, '2026-11-08', 'fondo_reserva');
select pg_temp.di('debe la segunda mitad del fondo y todavía no vence: sí se le llama', (select saldo_fondo = 900 from private.bloqueo_unidad(pg_temp.c1(), '90')) and pg_temp.llama('90') = 'sí');
select pg_temp.hoy('2027-01-01');
select pg_temp.di('desde la fecha de la segunda mitad queda bloqueada y ya no', pg_temp.bloq('90') and pg_temp.no('90'));
update public.cuotas set monto_pagado = monto, estado = 'pagada' where unidad = '90';
select pg_temp.di('al pagar se le vuelve a llamar', pg_temp.llama('90') = 'sí');
select pg_temp.hoy('2027-01-05');
select pg_temp.di('la caseta no llama justo a las de su lista de bloqueadas', (select array_agg(numero order by numero) from public.unidades where condominio_id = pg_temp.c1() and private.interfon_casa_bloqueada(condominio_id, numero)) = (select array_agg(x order by x) from unnest(pg_temp.lista()) x) and cardinality(pg_temp.lista()) > 3);

-- Convenio
select pg_temp.como('a1'); select pg_temp.pide('12', 6, 10);
select pg_temp.di('pedir el convenio no basta', pg_temp.no('12'));
select pg_temp.como('a4'); select pg_temp.decide((pg_temp.conv('12')).id, 'autorizar');
select pg_temp.di('autorizado sin el primer pago, todavía no', (pg_temp.conv('12')).estado = 'autorizado' and pg_temp.no('12'));
select pg_temp.paga((pg_temp.conv('12')).id, 500);
select pg_temp.di('con un pago incompleto, tampoco', pg_temp.no('12'));
select pg_temp.paga((pg_temp.conv('12')).id, 600);
select pg_temp.di('con el primer pago registrado se le vuelve a llamar, aunque todavía deba cuotas y fondo', pg_temp.sit((pg_temp.conv('12')).id) = 'al_corriente' and pg_temp.llama('12') = 'sí');
select pg_temp.hoy('2027-02-15');
select pg_temp.di('en los días de espera se le sigue llamando', pg_temp.llama('12') = 'sí');
select pg_temp.hoy('2027-02-16');
select pg_temp.di('si no cumple, se le deja de llamar el mismo día, sin esperar a nadie', pg_temp.sit((pg_temp.conv('12')).id) = 'vencido' and pg_temp.no('12'));
select private.convenios_diario();
select pg_temp.di('y sigue así con el convenio incumplido', (pg_temp.conv('12')).estado = 'incumplido' and pg_temp.no('12'));
select pg_temp.hoy('2027-01-05');

-- Marca manual de un acuerdo anterior
update public.unidades set convenio_pago = true where numero = '70';
select pg_temp.di('con la marca manual se le llama', pg_temp.llama('70') = 'sí');
update public.cobranza_reglas set convenio_marca_hasta = '2027-01-04';
select pg_temp.di('pasado el último día de la marca, no', pg_temp.bloq('70') and pg_temp.no('70'));

-- Lo que no cambia
select pg_temp.como('a7'); select public.interfon_enviar(pg_temp.c1(), '12', 'caseta', 'Mensaje de ejemplo');
select pg_temp.di('la caseta le puede escribir a una casa bloqueada', exists (select 1 from public.interfon_mensajes where unidad = '12' and de = 'caseta'));
select pg_temp.como('a1'); select public.interfon_enviar(pg_temp.c1(), '12', 'casa', 'Respuesta de ejemplo');
select pg_temp.di('y la casa a la caseta', exists (select 1 from public.interfon_mensajes where unidad = '12' and de = 'casa'));
select pg_temp.di('otro condominio no se afecta', not private.interfon_casa_bloqueada('10000000-0000-0000-0000-000000000002', '12'));
select pg_temp.di('un residente no puede llamar', pg_temp.falla($$select public.interfon_llamar(pg_temp.c1(), '80', 'Persona Ejemplo', 'visita')$$) = 'Sin permiso');
