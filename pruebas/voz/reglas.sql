-- «Dejar pasar» y «Entregar en la puerta»: qué permite la regla de la casa cuando nadie contesta, y qué rastro deja. Todo se deshace al final.
\set ON_ERROR_STOP 1
begin;
\set C '\'a0000000-0000-0000-0000-000000000001\''
alter table public.paquetes add column if not exists origen text not null default 'caseta';
-- La función de siempre, reducida: registra y avisa a la casa.
create or replace function public.registrar_paquete_caseta(p_condominio uuid, p_unidades text[], p_mensajeria text, p_guia text, p_nota text, p_placa text default null, p_foto_placa text default null, p_foto_ine text default null, p_repartidor text default null, p_autorizada boolean default null, p_modo text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from private.bloqueadas b where b.unidad = any(p_unidades)) then raise exception 'Paquetería bloqueada'; end if;
  insert into public.paquetes (condominio_id, unidad, mensajeria, autorizada, modo, nota) values (p_condominio, p_unidades[1], p_mensajeria, p_autorizada, p_modo, p_nota);
  perform private.avisar_unidad(p_condominio, p_unidades[1], 'Llegó una entrega para tu unidad', 'Unidad ' || p_unidades[1] || ' en vigilancia', '/residente/visitas');
  return jsonb_build_object('avisados', 1, 'sin_residente', '[]'::jsonb);
end $$;
create schema t; grant usage on schema t to authenticated;
create function t.soy(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || n, true) $$;
create function t.ok(bien boolean, que text) returns void language plpgsql as $$ begin if bien is distinct from true then raise exception 'FALLA: %', que; end if; raise notice 'ok  %', que; end $$;
create function t.falla(sql text, patron text, que text) returns void language plpgsql as $$ begin begin execute sql; exception when others then if sqlerrm !~* patron then raise exception 'FALLA: % (%)', que, sqlerrm; end if; raise notice 'ok  %', que; return; end; raise exception 'FALLA: % (no dio error)', que; end $$;
create function t.regla(m text, r text) returns void language plpgsql as $$ begin perform t.soy('02'); perform public.interfon_guardar_regla_casa('a0000000-0000-0000-0000-000000000001', '104', m, r); perform t.soy('01'); end $$;
create function t.llamada(m text, u text default '104', hace interval default '5 seconds') returns uuid language sql security definer as $$ insert into public.interfon_llamadas (condominio_id, unidad, visitante, motivo, estado, expira_en, creado_en) values ('a0000000-0000-0000-0000-000000000001', u, 'Persona Ejemplo', m, 'sin_respuesta', now() - hace, now() - hace) returning id $$;
create function t.entra(l uuid, quien text, u text default '104', ine text default 'foto', placa text default 'A pie') returns uuid language sql as $$ insert into public.visitas (condominio_id, registrada_por, unidad, visitante, vehiculo, foto_ine, fecha, estado, ingreso_en, interfon_regla_id) values ('a0000000-0000-0000-0000-000000000001', auth.uid(), u, quien, placa, ine, current_date, 'ingreso', now(), l) returning id $$;
create function t.paquete(l uuid, modo text, ine text default 'foto') returns void language sql as $$ select public.interfon_registrar_entrega_regla(l, 'Correo Ejemplo', null, null, 'A pie', null, ine, 'Pedro Ejemplo', modo) $$;
create function t.dato(l uuid) returns text language sql security definer as $$ select estado || '/' || coalesce(regla_aplicada, '-') || '/' || (regla_usada_en is not null) || '/' || (respondida_en is not null) || '/' || (usada_en is not null) from public.interfon_llamadas where id = l $$;
create function t.como_dueno(sql text) returns void language plpgsql security definer as $$ begin execute sql; end $$;
create function t.llama(u text) returns uuid language sql as $$ select public.interfon_llamar('a0000000-0000-0000-0000-000000000001', u, 'Persona Ejemplo', 'visita') $$;
create function t.sueltas() returns bigint language sql security definer as $$ select count(*) from public.interfon_llamadas where estado = 'llamando' $$;
create table t.x (k text primary key, v uuid); grant all on t.x to authenticated;
grant execute on all functions in schema t to authenticated;
set local role authenticated;

-- Qué se puede elegir para cada tipo
select t.soy('02');
select t.falla($$select t.regla('entrega', 'pasar')$$, 'Elige una opción', '«dejar pasar» no es para paquetes');
select t.falla($$select t.regla('visita', 'puerta')$$, 'Elige una opción', '«en la puerta» no es para visitas');
select t.falla($$select t.regla('servicio', 'puerta')$$, 'Elige una opción', 'ni para proveedores');
select t.falla($$select t.como_dueno('insert into public.interfon_reglas_casa (condominio_id, unidad, motivo, regla) values (''a0000000-0000-0000-0000-000000000001'', ''104'', ''entrega'', ''pasar'')')$$, 'opciones_check', 'tampoco escrito directo en la tabla');

-- Sin elegir, nada cambia
select t.soy('01'); insert into t.x values ('v0', t.llamada('visita'));
select t.ok(public.interfon_regla_de_llamada((select v from t.x where k = 'v0')) ->> 'regla' = 'no_entra', 'sin elegir se sigue sin dejar pasar');
select t.falla($$select t.entra((select v from t.x where k = 'v0'), 'Uno Ejemplo')$$, 'no permite', 'sin regla no se puede registrar por regla');

-- Visitas y proveedores
select t.regla('visita', 'pasar'), t.regla('servicio', 'pasar'), t.regla('entrega', 'puerta');
insert into t.x values ('v1', t.llamada('visita')), ('s1', t.llamada('servicio')), ('v2', t.llamada('visita')), ('ajena', t.llamada('visita', '107')), ('vieja', t.llamada('visita', '104', '3 hours')), ('v3', t.llamada('visita')), ('v4', t.llamada('visita'));
select t.ok(public.interfon_regla_de_llamada((select v from t.x where k = 'v1')) ->> 'regla' = 'pasar' and public.interfon_regla_de_llamada((select v from t.x where k = 'ajena')) ->> 'regla' = 'no_entra', 'la caseta ve la regla, solo la de esa casa');
select t.falla($$select t.entra((select v from t.x where k = 'v1'), 'Uno Ejemplo', '104', null)$$, 'INE o la placa', 'sin foto de la INE no entra');
select t.falla($$select t.entra((select v from t.x where k = 'v1'), 'Uno Ejemplo', '104', 'foto', '')$$, 'INE o la placa', 'sin placa no entra');
select t.falla($$select t.entra((select v from t.x where k = 'v1'), 'Uno Ejemplo', '107')$$, 'no es de esta casa', 'la llamada de una casa no sirve para otra');
select t.falla($$select t.entra((select v from t.x where k = 'ajena'), 'Uno Ejemplo', '107')$$, 'no permite', 'una casa sin regla no hereda la de otra');
select t.falla($$select t.entra((select v from t.x where k = 'vieja'), 'Uno Ejemplo')$$, 'ya es vieja', 'una llamada de hace horas no sirve');
insert into t.x select 'visita1', t.entra((select v from t.x where k = 'v1'), 'Uno Ejemplo');
select t.ok(t.dato((select v from t.x where k = 'v1')) = 'sin_respuesta/pasar/true/false/false', 'entra por la regla y la llamada sigue sin respuesta, nunca autorizada');
select t.ok((select interfon_llamada_id is null and interfon_regla_id is not null from public.visitas where visitante = 'Uno Ejemplo'), 'la entrada queda ligada a la regla y no a una autorización');
select t.falla($$select t.entra((select v from t.x where k = 'v1'), 'Dos Ejemplo')$$, 'Ya se registró', 'una llamada sirve para una sola entrada');
insert into t.x select 'visita2', t.entra((select v from t.x where k = 's1'), 'Tres Ejemplo');
select t.ok(t.dato((select v from t.x where k = 's1')) like 'sin_respuesta/pasar/true%', 'igual con proveedores');
select t.falla($$update public.visitas set interfon_regla_id = null where visitante = 'Uno Ejemplo'$$, 'no se puede cambiar', 'la caseta no borra el rastro');
select t.falla($$update public.visitas set unidad = '107' where visitante = 'Uno Ejemplo'$$, 'no se puede cambiar', 'ni pasa la entrada a otra casa');
insert into public.visitas (condominio_id, registrada_por, unidad, visitante, fecha, estado, ingreso_en) values (:C, auth.uid(), '104', 'Normal Ejemplo', current_date, 'ingreso', now());
select t.falla(format($$update public.visitas set interfon_regla_id = %L where visitante = 'Normal Ejemplo'$$, (select v from t.x where k = 'v2')), 'no se puede cambiar', 'ni se lo pone a otra entrada');
update public.visitas set salida_en = now() where visitante = 'Uno Ejemplo';
select t.ok((select salida_en is not null from public.visitas where visitante = 'Uno Ejemplo'), 'la salida se registra como siempre');

-- La respuesta de la casa manda, si llega antes
select t.soy('02'); select public.interfon_responder((select v from t.x where k = 'v2'), false);
select t.soy('01'); select t.falla($$select t.entra((select v from t.x where k = 'v2'), 'Cuatro Ejemplo')$$, 'ya contestó', 'con un no, la regla ya no aplica');
select t.como_dueno(format('update public.interfon_llamadas set contestada_en = now() where id = %L', (select v from t.x where k = 'v3')));
select t.falla($$select t.entra((select v from t.x where k = 'v3'), 'Cinco Ejemplo')$$, 'ya contestó', 'si contestó y no decidió, tampoco');
select t.soy('02');
select t.ok(public.interfon_responder((select v from t.x where k = 'v1'), false) ->> 'resultado' = 'tarde' and t.dato((select v from t.x where k = 'v1')) like 'sin_respuesta/pasar%', 'después de entrar por la regla ya no se responde esa llamada');
select t.falla(format($$insert into public.visitas (condominio_id, residente_id, registrada_por, unidad, visitante, vehiculo, foto_ine, fecha, estado, interfon_regla_id) values ('a0000000-0000-0000-0000-000000000001', auth.uid(), auth.uid(), '104', 'Seis Ejemplo', 'A pie', 'foto', current_date, 'ingreso', %L)$$, (select v from t.x where k = 'v4')), 'permiso|row-level', 'un residente no se registra la entrada solo');
select t.soy('01'); select public.interfon_repetir((select v from t.x where k = 'v1'), true);
select t.ok(t.dato((select v from t.x where k = 'v1')) like 'sin_respuesta/pasar%', 'ni se vuelve a llamar con ella');

-- Paquetes
insert into t.x values ('e1', t.llamada('entrega')), ('e2', t.llamada('entrega')), ('e3', t.llamada('entrega'));
select t.falla($$select t.paquete((select v from t.x where k = 'v4'), 'puerta')$$, 'no es de una entrega', 'una visita no se registra como paquete');
select t.falla($$select t.paquete((select v from t.x where k = 'e1'), 'puerta', '')$$, 'INE o la placa', 'el repartidor también se identifica');
select t.paquete((select v from t.x where k = 'e1'), 'vigilancia');
select t.ok((select count(*) = 1 and bool_and(modo = 'puerta' and autorizada is false and interfon_regla_id = (select v from t.x where k = 'e1')) from public.paquetes where unidad = '104'), 'el paquete va a la puerta, no autorizado y ligado a la regla');
select t.ok(t.dato((select v from t.x where k = 'e1')) = 'sin_respuesta/puerta/true/false/false', 'la llamada de la entrega sigue sin respuesta');
select t.soy('02'); select t.ok((select count(*) = 1 from public.notificaciones where titulo = 'Tu paquete va a la puerta de tu casa' and cuerpo not like '%vigilancia%') and not exists (select 1 from public.notificaciones where titulo like 'Llegó una entrega%'), 'el aviso a la casa dice que va a la puerta');
select t.soy('06'); select t.falla($$select t.paquete((select v from t.x where k = 'e2'), 'puerta')$$, 'permiso', 'otra caseta no');
select t.soy('02'); select t.falla($$select t.paquete((select v from t.x where k = 'e2'), 'puerta')$$, 'permiso', 'un residente tampoco');
select t.regla('entrega', 'caseta'); select t.falla($$select t.paquete((select v from t.x where k = 'e2'), 'puerta')$$, 'no permite', 'con «recibirlo en caseta» no se registra');
select t.regla('entrega', 'vigilante'); select t.paquete((select v from t.x where k = 'e2'), 'vigilancia');
select t.ok((select modo = 'vigilancia' and autorizada is false from public.paquetes where interfon_regla_id = (select v from t.x where k = 'e2')), 'si decide el vigilante, vale el modo que eligió');

-- Casa bloqueada por adeudo (en «Unidades bloqueadas»): no se le llama y ninguna regla suya aplica
insert into t.x values ('v5', t.llamada('visita')), ('w1', t.llamada('servicio')); select t.regla('entrega', 'puerta'), t.regla('servicio', 'vigilante');
select t.como_dueno($$insert into private.bloqueadas values ('104')$$);
select t.falla($$select t.llama('104')$$, 'Unidades bloqueadas', 'a una casa con adeudo no se le llama');
select t.ok(t.sueltas() = 0, 'y no queda ninguna llamada ni aviso');
select t.falla($$select public.interfon_repetir((select v from t.x where k = 'v5'), true)$$, 'Unidades bloqueadas', 'ni se le vuelve a llamar con una llamada anterior');
insert into t.x values ('otra', t.llama('107'));
select t.ok(t.dato((select v from t.x where k = 'otra')) like 'llamando%', 'a las demás casas se les llama igual');
select t.ok((select bool_and((public.interfon_regla_de_llamada(v) ->> 'bloqueada')::boolean) from t.x where k in ('e3', 'v4', 'w1')) and not (public.interfon_regla_de_llamada((select v from t.x where k = 'otra')) ->> 'bloqueada')::boolean, 'la caseta ve que sus reglas no aplican, y las de otra casa sí');
select t.falla($$select t.entra((select v from t.x where k = 'v4'), 'Siete Ejemplo')$$, 'Unidades bloqueadas', 'con adeudo no entra nadie por la regla');
select t.falla($$select t.entra((select v from t.x where k = 'w1'), 'Ocho Ejemplo')$$, 'Unidades bloqueadas', 'tampoco si la regla era que decida el vigilante');
select t.falla($$select t.paquete((select v from t.x where k = 'e3'), 'puerta')$$, 'Unidades bloqueadas', 'ni paquetes');
insert into public.visitas (condominio_id, registrada_por, unidad, visitante, vehiculo, foto_ine, fecha, estado, ingreso_en) values (:C, auth.uid(), '104', 'Acudió Ejemplo', 'A pie', 'foto', current_date, 'ingreso', now());
select t.ok(exists (select 1 from public.visitas where visitante = 'Acudió Ejemplo'), 'si el residente acude a la caseta, su visita se registra como siempre');
select t.soy('03'); select public.interfon_enviar(:C, '104', 'casa', 'Mensaje de ejemplo'); select t.soy('01'); select public.interfon_enviar(:C, '104', 'caseta', 'Respuesta de ejemplo');
select t.ok((select count(*) = 2 from public.interfon_mensajes where unidad = '104'), 'los mensajes no cambian, en los dos sentidos');
select t.falla($$select private.interfon_casa_bloqueada('a0000000-0000-0000-0000-000000000001', '104')$$, 'permission denied', 'nadie consulta el bloqueo directo');
select t.como_dueno($$delete from private.bloqueadas$$);
insert into t.x values ('vuelve', t.llama('104'));
select t.ok(t.dato((select v from t.x where k = 'vuelve')) like 'llamando%', 'al quitarse el bloqueo se le vuelve a llamar, sin hacer nada más');
select t.soy('02'); select public.interfon_responder((select v from t.x where k = 'vuelve'), true);
select t.ok(t.dato((select v from t.x where k = 'vuelve')) like 'autorizada%', 'y puede autorizar'); select t.soy('01');

-- Limpieza por antigüedad
select t.como_dueno('update public.interfon_llamadas set creado_en = now() - interval ''91 days''; select private.interfon_diario()');
select t.ok(not exists (select 1 from public.visitas where interfon_regla_id is not null) and exists (select 1 from public.visitas where visitante = 'Uno Ejemplo') and not exists (select 1 from public.paquetes where interfon_regla_id is not null), 'al borrarse las llamadas viejas, las bitácoras se quedan');
reset role;
rollback;
