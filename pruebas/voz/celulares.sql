-- Registro de los celulares que usan la app (celulares_app.sql). Todo se deshace al final.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.soy(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || n, true) $$;
create function pg_temp.ok(bien boolean, que text) returns void language plpgsql as $$ begin if bien is distinct from true then raise exception 'FALLA: %', que; end if; raise notice 'ok  %', que; end $$;
create function pg_temp.aviso() returns text language plpgsql as $$ begin perform pg_temp.soy('01'); return (select aviso from public.interfon_casas('a0000000-0000-0000-0000-000000000001') where unidad = '104'); end $$;
create function pg_temp.de(r text) returns text language sql as $$ select right(user_id::text, 2) from public.celulares_app where registro = r $$;
do $$
begin
  delete from public.suscripciones_push;
  perform pg_temp.ok(pg_temp.aviso() = 'sin_avisos', 'sin navegador ni app, la caseta ve que la casa no tiene avisos');
  perform pg_temp.soy('02'); perform public.registrar_celular('registro-uno', 'huella');
  perform pg_temp.ok(pg_temp.de('registro-uno') = '02', 'el celular queda con la cuenta abierta');
  perform pg_temp.ok(pg_temp.aviso() = 'con_avisos', 'y la caseta ve que ya se le puede avisar');
  perform pg_temp.soy('03'); perform public.quitar_celular('registro-uno');
  perform pg_temp.ok(pg_temp.de('registro-uno') = '02', 'otra cuenta no lo puede quitar');
  perform public.registrar_celular('registro-uno');
  perform pg_temp.ok(pg_temp.de('registro-uno') = '03' and (select count(*) = 1 from public.celulares_app), 'si entra otra persona en ese celular, deja de avisar a la anterior');
  perform public.quitar_celular('registro-uno');
  perform pg_temp.ok(not exists (select 1 from public.celulares_app), 'al cerrar la sesión se quita');
  for i in 1..12 loop perform public.registrar_celular('registro-' || lpad(i::text, 3, '0')); update public.celulares_app set visto_en = now() - make_interval(mins => 20 - i) where registro = 'registro-' || lpad(i::text, 3, '0'); end loop;
  perform public.registrar_celular('registro-012');
  perform pg_temp.ok((select count(*) = 10 from public.celulares_app) and pg_temp.de('registro-012') = '03' and pg_temp.de('registro-001') is null, 'como mucho diez por cuenta: se van los más viejos');
  begin perform public.registrar_celular('<script>'); raise exception 'pasó'; exception when check_violation then perform pg_temp.ok(true, 'un registro raro no entra'); end;
  perform set_config('request.jwt.claim.sub', '', true);
  begin perform public.registrar_celular('registro-sin-cuenta'); raise exception 'pasó'; exception when raise_exception then perform pg_temp.ok(sqlerrm = 'Sin permiso', 'sin cuenta no se registra'); end;
end $$;
set local role authenticated;
do $$ begin perform 1 from public.celulares_app; raise exception 'FALLA: se pueden leer los registros'; exception when insufficient_privilege then raise notice 'ok  nadie puede leer los registros'; end $$;
reset role; set local role anon;
do $$ begin perform public.registrar_celular('registro-anonimo'); raise exception 'FALLA: sin sesión se puede registrar'; exception when insufficient_privilege then raise notice 'ok  sin sesión no se puede ni intentar'; end $$;
rollback;
