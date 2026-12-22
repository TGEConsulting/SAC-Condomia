-- Reglas de la voz en la base: quién contesta, quién puede hablar y qué deja de sonar. Todo se deshace al final.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.soy(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || n, true) $$;
create function pg_temp.ok(bien boolean, que text) returns void language plpgsql as $$ begin if bien is distinct from true then raise exception 'FALLA: %', que; end if; raise notice 'ok  %', que; end $$;
create function pg_temp.llamar(quien text default 'Persona Ejemplo') returns uuid language plpgsql as $$ begin perform pg_temp.soy('01'); return public.interfon_llamar('a0000000-0000-0000-0000-000000000001', '104', quien, 'visita'); end $$;
create function pg_temp.contesta(n text, l uuid) returns text language plpgsql as $$ begin perform pg_temp.soy(n); return public.interfon_contestar(l) ->> 'resultado'; exception when others then return sqlerrm; end $$;
create function pg_temp.lado(n text, l uuid) returns text language plpgsql as $$ begin perform pg_temp.soy(n); return (select lado from public.interfon_voz(l)); end $$;
do $$
declare l uuid; x timestamptz;
begin
  l := pg_temp.llamar();
  perform pg_temp.ok(pg_temp.lado('01', l) is null, 'sin contestar, la caseta no tiene pase');
  perform pg_temp.ok(pg_temp.lado('02', l) is null, 'sin contestar, la casa no tiene pase');
  perform pg_temp.ok(pg_temp.contesta('05', l) = 'Sin permiso', 'otra casa no puede contestar');
  perform pg_temp.ok(pg_temp.contesta('01', l) = 'Sin permiso', 'la caseta no puede contestar por la casa');
  perform pg_temp.ok(pg_temp.contesta('04', l) = 'Sin permiso', 'la administración no puede contestar');
  perform pg_temp.ok(pg_temp.contesta('02', l) = 'ok', 'la casa contesta');
  perform pg_temp.ok(pg_temp.contesta('02', l) = 'ok', 'quien contestó puede volver a entrar');
  perform pg_temp.ok(pg_temp.contesta('03', l) = 'ya_contestada', 'otra persona de la casa ya no');
  perform pg_temp.ok(pg_temp.lado('02', l) = 'casa' and pg_temp.lado('01', l) = 'caseta', 'los dos lados tienen pase');
  perform pg_temp.ok(pg_temp.lado('03', l) is null and pg_temp.lado('04', l) is null and pg_temp.lado('05', l) is null and pg_temp.lado('06', l) is null, 'nadie más tiene pase');
  perform pg_temp.ok((select expira_en = contestada_en + interval '3 minutes' and estado = 'llamando' and respondida_en is null from public.interfon_llamadas where id = l), 'tres minutos para hablar, sin autorizar nada');
  perform pg_temp.ok(not exists (select 1 from public.notificaciones where url like '%' || l and push_enviado_en is null), 'no quedan avisos por mandar');
  update public.interfon_llamadas set avisado_en = now() - interval '1 minute' where id = l;
  perform pg_temp.soy('01'); perform public.interfon_repetir(l, false);
  perform pg_temp.ok(not exists (select 1 from public.notificaciones where url like '%' || l and push_enviado_en is null), 'mientras hablan no se vuelve a avisar');
  perform pg_temp.soy('03'); perform public.interfon_responder(l, true);
  perform pg_temp.ok((select estado = 'autorizada' from public.interfon_llamadas where id = l), 'cualquiera de la casa autoriza con el botón');
  perform pg_temp.ok((select expira_en <= now() from public.interfon_llamadas where id = l), 'al responder se acaba el tiempo, para no tapar a la siguiente visita');
  perform pg_temp.ok(pg_temp.lado('02', l) is null and pg_temp.lado('01', l) is null, 'al autorizar se acaban los pases');
  perform pg_temp.ok(pg_temp.contesta('02', l) = 'ya_respondida', 'ya respondida: no se contesta');

  l := pg_temp.llamar('Dos'); perform pg_temp.contesta('02', l);
  update public.interfon_llamadas set expira_en = now() - interval '1 second' where id = l;
  perform pg_temp.ok(pg_temp.lado('02', l) is null and pg_temp.lado('01', l) is null, 'pasado el tiempo no hay pase');
  perform pg_temp.ok(pg_temp.contesta('02', l) = 'tarde', 'pasado el tiempo no se contesta');
  perform pg_temp.soy('01'); perform public.interfon_cerrar(l, false);
  perform pg_temp.ok((select estado = 'sin_respuesta' from public.interfon_llamadas where id = l), 'hablar sin autorizar cuenta como sin respuesta');
  perform public.interfon_repetir(l, true);
  perform pg_temp.ok((select estado = 'llamando' and contestada_en is null and contestada_por is null from public.interfon_llamadas where id = l), 'otro intento empieza sin contestar');
  perform pg_temp.ok(exists (select 1 from public.notificaciones where url like '%' || l and push_enviado_en is null), 'y vuelve a avisar');
  perform pg_temp.contesta('03', l);
  perform pg_temp.ok(pg_temp.lado('03', l) = 'casa' and pg_temp.lado('02', l) is null, 'esta vez contestó la otra persona');
  perform pg_temp.soy('01'); perform public.interfon_cerrar(l, true);
  perform pg_temp.ok(pg_temp.lado('03', l) is null and pg_temp.contesta('03', l) = 'cancelada', 'si la caseta cancela se acaba');

  l := pg_temp.llamar('Tres'); update public.condominios set modulos = '{}' where id = 'a0000000-0000-0000-0000-000000000001';
  perform pg_temp.ok(pg_temp.contesta('02', l) like 'El interfón no está activo%', 'con el interfón apagado no se contesta');
end $$;
set local role authenticated;
do $$ begin perform contestada_por from public.interfon_llamadas; raise exception 'FALLA: se puede leer quién contestó'; exception when insufficient_privilege then raise notice 'ok  quién contestó no se puede leer'; end $$;
reset role; set local role anon;
do $$ begin perform public.interfon_voz(gen_random_uuid()); raise exception 'FALLA: sin sesión se puede pedir'; exception when insufficient_privilege then raise notice 'ok  sin sesión no se puede ni preguntar'; end $$;
rollback;
