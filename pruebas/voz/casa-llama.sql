-- La casa llama a la caseta: cuándo se puede, quién contesta, quién habla, cómo se cambia un «no» y qué rastro deja. Todo se deshace al final.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.soy(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || n, true) $$;
create function pg_temp.ok(bien boolean, que text) returns void language plpgsql as $$ begin if bien is distinct from true then raise exception 'FALLA: %', que; end if; raise notice 'ok  %', que; end $$;
create function pg_temp.llamar(quien text default 'Persona Ejemplo', casa text default '104') returns uuid language plpgsql as $$ begin perform pg_temp.soy('01'); return public.interfon_llamar('a0000000-0000-0000-0000-000000000001', casa, quien, 'visita'); end $$;
-- Una llamada de la caseta que nadie contestó, hace tantos minutos.
create function pg_temp.perdida(hace int default 1, quien text default 'Persona Ejemplo', casa text default '104') returns uuid language plpgsql as $$ declare l uuid := pg_temp.llamar(quien, casa); begin
  update public.interfon_llamadas set expira_en = now() - make_interval(mins => hace), creado_en = now() - make_interval(mins => hace, secs => 40), estado = 'sin_respuesta' where id = l; return l; end $$;
create function pg_temp.casa(n text, l uuid) returns text language plpgsql as $$ begin perform pg_temp.soy(n); perform public.interfon_llamar_caseta(l); return 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.ultima(l uuid) returns uuid language sql as $$ select id from public.interfon_devoluciones where llamada_id = l and estado in ('llamando', 'contestada') order by ctid desc limit 1 $$;
create function pg_temp.caseta(n text, d uuid) returns text language plpgsql as $$ begin perform pg_temp.soy(n); return public.interfon_caseta_contestar(d); exception when others then return sqlerrm; end $$;
create function pg_temp.decide(n text, d uuid, si boolean) returns text language plpgsql as $$ begin perform pg_temp.soy(n); return public.interfon_devolucion_responder(d, si) ->> 'resultado'; exception when others then return sqlerrm; end $$;
create function pg_temp.lados(n text, d uuid) returns text language plpgsql as $$ begin perform pg_temp.soy(n); return (select array_to_string(lados, ',') from public.interfon_devolucion_voz(d)); end $$;
create function pg_temp.avisos(n text, texto text) returns bigint language sql as $$ select count(*) from public.notificaciones where right(user_id::text, 2) = n and titulo like texto $$;
insert into public.inscripciones (user_id, condominio_id, rol) values ('00000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'vigilante'); -- otro turno
do $$
declare l uuid; l2 uuid; d uuid; d2 uuid; e text; v int;
begin
  -- Cuándo se puede
  l := pg_temp.llamar();
  perform pg_temp.ok(pg_temp.casa('02', l) like 'La caseta te está llamando%', 'mientras la caseta llama, la casa contesta esa llamada');
  perform pg_temp.soy('01'); perform public.interfon_cerrar(l, true);
  perform pg_temp.ok((select estado = 'cancelada' from public.interfon_llamadas where id = l) and pg_temp.casa('02', l) = 'ok', 'si la caseta canceló, la casa puede llamar');
  d := pg_temp.ultima(l);
  e := pg_temp.decide('02', d, true);
  perform pg_temp.ok(e = 'tarde' and (select estado = 'cancelada' from public.interfon_llamadas where id = l), 'pero no autoriza hasta que le contesten');
  perform pg_temp.caseta('01', d);
  e := pg_temp.decide('02', d, true);
  perform pg_temp.ok(e = 'ok' and (select estado = 'autorizada' and respondida_en is not null and no_antes_en is null from public.interfon_llamadas where id = l), 'y ahí sí autoriza la llamada cancelada');
  l := pg_temp.llamar('Cancelada No');
  perform pg_temp.soy('01'); perform public.interfon_cerrar(l, true);
  perform pg_temp.casa('02', l); d := pg_temp.ultima(l); perform pg_temp.caseta('01', d);
  e := pg_temp.decide('02', d, false);
  perform pg_temp.ok(e = 'ok' and (select estado = 'no_autorizada' from public.interfon_llamadas where id = l), 'o dice que no');
  l := pg_temp.llamar('Cancelada Vieja');
  perform pg_temp.soy('01'); perform public.interfon_cerrar(l, true);
  update public.interfon_llamadas set expira_en = now() - interval '30 minutes' where id = l;
  perform pg_temp.ok(pg_temp.casa('02', l) like 'Ya pasaron 30 minutos%', 'también con 30 minutos');
  delete from public.interfon_llamadas; delete from public.notificaciones;
  l := pg_temp.perdida(29);
  perform pg_temp.ok(pg_temp.casa('05', l) = 'Sin permiso' and pg_temp.casa('04', l) = 'Sin permiso' and pg_temp.casa('01', l) = 'Sin permiso', 'solo la casa a la que llamaron');
  l2 := pg_temp.perdida(30);
  perform pg_temp.ok(pg_temp.casa('02', l2) like 'Ya pasaron 30 minutos%', 'a los 30 minutos ya no');
  insert into private.bloqueadas values ('104');
  perform pg_temp.ok(pg_temp.casa('02', l) like 'Tu casa está en «Unidades bloqueadas»%', 'una casa bloqueada no llama');
  delete from private.bloqueadas;
  update public.condominios set modulos = modulos - 'interfon_voz' where id = 'a0000000-0000-0000-0000-000000000001';
  perform pg_temp.ok(pg_temp.casa('02', l) like 'Hablar con la caseta no está activo%', 'sin la voz encendida no se llama');
  update public.condominios set modulos = modulos || '{"interfon_voz":true}' where id = 'a0000000-0000-0000-0000-000000000001';
  update public.inscripciones set creado_en = now() where unidad = '104' and right(user_id::text, 2) = '03';
  perform pg_temp.ok(pg_temp.casa('03', l) = 'Sin permiso', 'quien llegó a la casa después no llama por esa visita');
  update public.inscripciones set creado_en = now() - interval '1 year' where unidad = '104';

  -- Suena
  perform pg_temp.ok(pg_temp.casa('02', l) = 'ok', 'a los 29 minutos sí');
  d := pg_temp.ultima(l);
  perform pg_temp.ok(pg_temp.avisos('01', 'La casa 104 te llama') = 1 and pg_temp.avisos('06', 'La casa 104 te llama') = 1, 'avisa a todas las cuentas de la caseta');
  perform pg_temp.ok(pg_temp.avisos('04', 'La casa%') = 0 and pg_temp.avisos('05', 'La casa%') = 0, 'y a nadie más');
  perform pg_temp.ok(pg_temp.casa('03', l) = 'Tu casa ya está llamando a la caseta.', 'otra persona de la casa no llama a la vez');
  begin perform pg_temp.llamar(); e := 'ok'; exception when others then e := sqlerrm; end;
  perform pg_temp.ok(e like 'La casa 104 te está llamando%', 'la caseta no le llama al mismo tiempo: le dice que conteste');
  perform pg_temp.soy('01');
  begin perform public.interfon_repetir(l2, true); e := 'ok'; exception when others then e := sqlerrm; end;
  perform pg_temp.ok(e like 'La casa 104 te está llamando%' or e like 'Esta llamada ya es vieja%', 'ni repite una llamada anterior');
  perform pg_temp.ok(pg_temp.casa('05', pg_temp.perdida(1, 'Otra', '107')) = 'ok', 'otra casa sí puede llamar a la vez');
  update public.notificaciones set push_enviado_en = now();
  perform pg_temp.soy('02'); perform public.interfon_caseta_repetir(d);
  perform pg_temp.ok(not exists (select 1 from public.notificaciones where push_enviado_en is null), 'no repite el aviso antes de 10 segundos');
  update public.interfon_devoluciones set avisado_en = now() - interval '11 seconds' where id = d;
  perform public.interfon_caseta_repetir(d);
  perform pg_temp.ok((select count(*) from public.notificaciones where push_enviado_en is null) = 2, 'después sí, sin crear otro');

  -- Contesta
  perform pg_temp.ok(pg_temp.decide('02', d, true) = 'tarde' and (select estado = 'sin_respuesta' from public.interfon_llamadas where id = l), 'mientras suena todavía no se autoriza');
  perform pg_temp.ok(pg_temp.lados('02', d) is null and pg_temp.lados('01', d) is null, 'ni se habla');
  perform pg_temp.ok(pg_temp.caseta('02', d) = 'Sin permiso' and pg_temp.caseta('04', d) = 'Sin permiso', 'solo contesta la caseta');
  perform pg_temp.ok(pg_temp.caseta('01', d) = 'ok' and pg_temp.caseta('06', d) = 'ya_contestada', 'el primero que contesta habla');
  perform pg_temp.ok(pg_temp.lados('02', d) = 'casa' and pg_temp.lados('01', d) = 'caseta', 'hablan quien llamó y quien contestó');
  perform pg_temp.ok(pg_temp.lados('03', d) is null and pg_temp.lados('04', d) is null and pg_temp.lados('05', d) is null and pg_temp.lados('06', d) is null, 'nadie más');
  select segundos into v from (select pg_temp.soy('02')) x, public.interfon_devolucion_voz(d); 
  perform pg_temp.ok(v = 180, 'como mucho 3 minutos');
  perform pg_temp.ok(not exists (select 1 from public.notificaciones where url like '%casa=' || d and push_enviado_en is null) and pg_temp.avisos('06', 'Ya se contestó a la casa 104') = 1, 'los demás equipos dejan de sonar');
  perform pg_temp.ok(pg_temp.decide('05', d, true) = 'Sin permiso' and pg_temp.decide('01', d, true) = 'Sin permiso' and pg_temp.decide('04', d, true) = 'Sin permiso', 'solo la casa autoriza');
  perform pg_temp.ok((select estado = 'sin_respuesta' from public.interfon_llamadas where id = l), 'hablar no autoriza');
  perform pg_temp.soy('01'); perform public.interfon_devolucion_terminar(d);
  perform pg_temp.ok(pg_temp.lados('02', d) is null and pg_temp.lados('01', d) is null, 'al colgar la caseta se acaban los pases');
  e := pg_temp.decide('03', d, true);
  perform pg_temp.ok(e = 'ok' and (select estado = 'autorizada' and no_antes_en is null from public.interfon_llamadas where id = l), 'ya colgada, cualquiera de la casa autoriza dentro de su tiempo');
  perform pg_temp.ok(pg_temp.avisos('01', 'Casa 104: autorizado') = 1, 'le avisa al vigilante que contestó');
  perform pg_temp.ok(pg_temp.decide('02', d, false) = 'ya_respondida' and (select estado = 'autorizada' from public.interfon_llamadas where id = l), 'un sí no se cambia');
  perform pg_temp.ok(pg_temp.casa('02', l) = 'Tu casa ya autorizó esta entrada.', 'autorizada ya no se ofrece');
  perform pg_temp.soy('01');
  insert into public.visitas (condominio_id, unidad, visitante, fecha, estado, ingreso_en, registrada_por, interfon_llamada_id) values ('a0000000-0000-0000-0000-000000000001', '104', 'Persona Ejemplo', current_date, 'ingreso', now(), '00000000-0000-0000-0000-000000000001', l);
  perform pg_temp.ok((select usada_en is not null from public.interfon_llamadas where id = l), 'con esa autorización se registra la entrada, como siempre');

  -- Un «no» que cambia a «sí»
  l := pg_temp.llamar('Persona Negada'); perform pg_temp.soy('02'); perform public.interfon_responder(l, false);
  update public.interfon_llamadas set respondida_en = now() - interval '5 minutes', expira_en = now() - interval '5 minutes' where id = l;
  perform pg_temp.ok((public.interfon_responder(l, true) ->> 'resultado') = 'ya_respondida', 'sin llamar, un no no se cambia');
  perform pg_temp.casa('03', l); d := pg_temp.ultima(l); perform pg_temp.caseta('06', d);
  e := pg_temp.decide('03', d, false);
  perform pg_temp.ok(e = 'ok' and (select estado = 'no_autorizada' and respondida_en < now() and no_antes_en is null from public.interfon_llamadas where id = l), 'dejarlo en no conserva la primera respuesta');
  perform pg_temp.ok(pg_temp.decide('03', d, true) = 'ok', 'al hablar se puede cambiar a sí');
  perform pg_temp.ok((select estado = 'autorizada' and respondida_en = now() and right(respondida_por::text, 2) = '03' and no_antes_en = now() - interval '5 minutes' and right(no_antes_por::text, 2) = '02' from public.interfon_llamadas where id = l), 'queda quién dijo que no, cuándo, y quién lo cambió');
  perform pg_temp.ok(pg_temp.avisos('02', 'Tu casa cambió la respuesta a la caseta') = 1, 'le avisa a quien había dicho que no');
  perform pg_temp.ok(exists (select 1 from public.notificaciones where right(user_id::text, 2) = '06' and titulo = 'Casa 104: autorizado' and cuerpo like '%Antes había dicho que no.'), 'y al vigilante, que antes era no');
  perform pg_temp.soy('04');
  perform pg_temp.ok((select llamo = 'Luis Ejemplo' and contesto = 'Vigilante Otro' and nego = 'Ana Ejemplo' from public.interfon_devoluciones_personas(array[l])), 'la administración ve los nombres');
  perform pg_temp.soy('05'); perform pg_temp.ok(not exists (select 1 from public.interfon_devoluciones_personas(array[l])), 'el comité y otras casas no');
  perform pg_temp.soy('01'); perform pg_temp.ok(not exists (select 1 from public.interfon_devoluciones_personas(array[l])), 'la caseta tampoco');

  -- Se acaba el tiempo para decidir
  l := pg_temp.perdida(10, 'Tarde'); perform pg_temp.casa('02', l); d := pg_temp.ultima(l); perform pg_temp.caseta('01', d);
  update public.interfon_devoluciones set expira_en = now() where id = d;
  perform pg_temp.ok(pg_temp.decide('02', d, true) = 'tarde' and pg_temp.lados('02', d) is null, 'a los 3 minutos ya no se habla ni se decide');

  -- Nadie contesta, se cancela, ya se fue; y el tope
  perform pg_temp.casa('02', l); d := pg_temp.ultima(l);
  perform pg_temp.soy('03'); perform public.interfon_devolucion_terminar(d);
  perform pg_temp.ok((select estado = 'llamando' from public.interfon_devoluciones where id = d), 'solo quien llamó la cancela');
  update public.interfon_devoluciones set expira_en = now() where id = d;
  perform public.interfon_devolucion_terminar(d);
  perform pg_temp.ok((select estado = 'sin_respuesta' from public.interfon_devoluciones where id = d) and pg_temp.avisos('01', 'Llamada perdida de la casa 104') = 1, 'si nadie contesta, la caseta ve la llamada perdida');
  perform pg_temp.ok(pg_temp.caseta('01', d) = 'sin_respuesta', 'y ya no se contesta');
  perform pg_temp.casa('02', l); d := pg_temp.ultima(l);
  perform pg_temp.soy('02');
  begin perform public.interfon_caseta_no_atender(d, 'se_fue'); e := 'ok'; exception when others then e := sqlerrm; end;
  perform pg_temp.ok(e = 'Sin permiso', 'la casa no responde por la caseta');
  perform pg_temp.soy('01'); perform public.interfon_caseta_no_atender(d, 'se_fue');
  perform pg_temp.ok((select estado = 'se_fue' from public.interfon_devoluciones where id = d) and pg_temp.decide('02', d, true) = 'tarde', 'la caseta avisa que ya se fue y nadie autoriza');
  perform pg_temp.ok(pg_temp.casa('02', l) like 'Tu casa ya llamó 3 veces%', 'como mucho 3 llamadas por visita');

  -- Ya entró por la regla de la casa
  l := pg_temp.perdida(2, 'Por Regla'); perform pg_temp.casa('02', l); d := pg_temp.ultima(l); perform pg_temp.caseta('01', d);
  update public.interfon_llamadas set regla_aplicada = 'pasar', regla_usada_en = now() where id = l;
  perform pg_temp.ok(pg_temp.decide('02', d, true) = 'tarde' and (select estado = 'sin_respuesta' from public.interfon_llamadas where id = l), 'si ya entró por la regla, nada cambia');
  perform pg_temp.ok(pg_temp.casa('02', l) like 'Ya entró por la regla%', 'ni se vuelve a llamar por ella');

  -- La misma cuenta en los dos lados
  l := pg_temp.perdida(2, 'Misma Cuenta', '110'); perform pg_temp.casa('01', l); d := pg_temp.ultima(l); perform pg_temp.caseta('01', d);
  perform pg_temp.ok(pg_temp.lados('01', d) = 'casa,caseta', 'una cuenta que es vigilante y residente tiene los dos lados');

  perform pg_temp.ok(not exists (select 1 from public.interfon_devoluciones x join public.interfon_llamadas y on y.id = x.llamada_id where x.unidad <> y.unidad), 'cada llamada queda en su casa');
  delete from public.interfon_llamadas where id = l;
  perform pg_temp.ok(not exists (select 1 from public.interfon_devoluciones where id = d), 'se borra junto con la llamada de la caseta');
end $$;
create temp table lee as select id, llamada_id, unidad from public.interfon_devoluciones; grant select on lee to authenticated;
set local role authenticated;
do $$ begin
  perform pg_temp.soy('02'); perform pg_temp.ok((select count(*) from public.interfon_devoluciones) = (select count(*) from lee where unidad = '104'), 'la casa lee solo las suyas');
  perform pg_temp.soy('05'); perform pg_temp.ok((select count(*) from public.interfon_devoluciones) = (select count(*) from lee where unidad = '107'), 'otra casa, las de ella');
  perform pg_temp.soy('04'); perform pg_temp.ok((select count(*) from public.interfon_devoluciones) = (select count(*) from lee), 'la administración, todas');
  perform pg_temp.soy('07'); perform pg_temp.ok(not exists (select 1 from public.interfon_devoluciones), 'otro condominio, ninguna');
  begin perform creada_por from public.interfon_devoluciones; raise exception 'FALLA: se lee quién llamó'; exception when insufficient_privilege then raise notice 'ok  qué cuenta llamó no se puede leer'; end;
  begin update public.interfon_devoluciones set estado = 'cancelada'; raise exception 'FALLA: se puede escribir'; exception when insufficient_privilege then raise notice 'ok  nadie escribe directo en la tabla'; end;
end $$;
reset role; set local role anon;
do $$ begin perform public.interfon_llamar_caseta(gen_random_uuid()); raise exception 'FALLA: sin sesión se puede llamar'; exception when insufficient_privilege then raise notice 'ok  sin sesión no se puede llamar'; end $$;
rollback;
