-- Reglas de la base para la videoconferencia. Todo se deshace al final.
begin;
create function pg_temp.di(que text, bien boolean) returns void language plpgsql as $$ begin raise notice '%', case when bien then 'ok   ' else 'FALLA ' end || que; end $$;
create function pg_temp.soy(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000' || n, true) $$;
-- Corre como persona con sesión y devuelve el error, o «bien».
create function pg_temp.prueba(q text) returns text language plpgsql as $$ begin set local role authenticated; execute q; reset role; return 'bien'; exception when others then reset role; return sqlerrm; end $$;
do $$
declare a uuid := 'c0000000-0000-0000-0000-000000000001'; p uuid := 'd0000000-0000-0000-0000-000000000002'; r text; n int;
  entrar text := 'select public.asamblea_video_entrar(''c0000000-0000-0000-0000-000000000001'', ''%s'')';
  votar text := 'select public.votar(''d0000000-0000-0000-0000-000000000002'', ''%s'', ''%s'')';
begin
  perform pg_temp.soy('00201');
  r := pg_temp.prueba(format(entrar, '201')); perform pg_temp.di('cerrada: nadie entra', r = 'La videoconferencia no está abierta.');
  update public.asambleas set video = true, video_abierta_en = now() where id = a;
  r := pg_temp.prueba(format(entrar, '202')); perform pg_temp.di('no se entra por la casa de otro', r = 'Sin permiso');
  r := pg_temp.prueba(format(entrar, '201')); perform pg_temp.di('la casa entra', r = 'bien');
  perform pg_temp.di('queda su asistencia, a distancia, con hora y nombre', exists (select 1 from public.asamblea_asistencia where asamblea_id = a and unidad = '201' and not presencial and conectada_en is not null and asistente = 'Vecino 1'));
  r := pg_temp.prueba(format(entrar, '201')); select count(*) into n from public.asamblea_asistencia where asamblea_id = a; perform pg_temp.di('volver a entrar no la duplica', r = 'bien' and n = 1);
  perform pg_temp.soy('00007'); r := pg_temp.prueba(format(entrar, '101')); perform pg_temp.di('un vecino de otro condominio no entra', r = 'Sin permiso');
  perform pg_temp.soy('00001'); r := pg_temp.prueba(format(entrar, '201')); perform pg_temp.di('la caseta no entra', r = 'Sin permiso');
  -- Confirmó desde antes: conserva su nombre y al entrar se marca.
  perform pg_temp.soy('00202');
  r := pg_temp.prueba('select public.confirmar_asistencia(''c0000000-0000-0000-0000-000000000001'', ''202'', ''Doña Ana'')');
  perform pg_temp.di('confirmar no marca que entró', exists (select 1 from public.asamblea_asistencia where unidad = '202' and conectada_en is null));
  r := pg_temp.prueba(format(entrar, '202')); perform pg_temp.di('al entrar se marca y conserva el nombre', exists (select 1 from public.asamblea_asistencia where unidad = '202' and conectada_en is not null and asistente = 'Doña Ana'));
  -- Votar
  r := pg_temp.prueba(format(votar, '202', 'favor')); perform pg_temp.di('antes de iniciar no se vota', r like 'La votación%');
  update public.asambleas set estado = 'en_curso' where id = a; update public.asamblea_puntos set abierta = true where id = p;
  r := pg_temp.prueba(format(votar, '202', 'favor')); r := pg_temp.prueba(format(votar, '202', 'contra'));
  select count(*) into n from public.asamblea_votos where punto_id = p; perform pg_temp.di('un voto por casa: el último reemplaza', n = 1 and exists (select 1 from public.asamblea_votos where unidad = '202' and voto = 'contra'));
  r := pg_temp.prueba(format(votar, '201', 'favor')); perform pg_temp.di('no se vota por otra casa', r = 'Sin permiso');
  perform pg_temp.soy('00203'); r := pg_temp.prueba(format(votar, '203', 'favor')); perform pg_temp.di('sin asistencia no se vota', r like 'Confirma primero%');
  r := pg_temp.prueba('select public.confirmar_asistencia(''c0000000-0000-0000-0000-000000000001'', ''203'', ''x'')'); r := pg_temp.prueba(format(votar, '203', 'favor'));
  perform pg_temp.di('votar sin entrar al video también cuenta como presente', r = 'bien' and exists (select 1 from public.asamblea_asistencia where unidad = '203' and conectada_en is not null));
  update public.asambleas set video = false where id = a;
  perform pg_temp.soy('00204'); r := pg_temp.prueba('select public.confirmar_asistencia(''c0000000-0000-0000-0000-000000000001'', ''204'', ''x'')'); r := pg_temp.prueba(format(votar, '204', 'favor'));
  perform pg_temp.di('en una Asamblea sin video votar queda como siempre', r = 'bien' and exists (select 1 from public.asamblea_asistencia where unidad = '204' and conectada_en is null));
  update public.asambleas set video = true where id = a;
  -- Cierres
  update public.asambleas set video_abierta_en = now() - interval '8 hours 1 minute' where id = a; r := pg_temp.prueba(format(entrar, '204')); perform pg_temp.di('después de 8 horas ya no se entra', r = 'La videoconferencia ya terminó.');
  update public.asambleas set video_abierta_en = now(), estado = 'cerrada' where id = a; r := pg_temp.prueba(format(entrar, '204')); perform pg_temp.di('cerrada la Asamblea ya no se entra', r = 'La videoconferencia no está abierta.');
  update public.asambleas set estado = 'en_curso' where id = a; update public.condominios set modulos = modulos - 'asamblea_video' where id = 'a0000000-0000-0000-0000-000000000001';
  r := pg_temp.prueba(format(entrar, '204')); perform pg_temp.di('con el módulo apagado no se entra', r = 'La videoconferencia no está activa en este condominio.');
  -- Un vecino no abre la sala
  r := pg_temp.prueba('update public.asambleas set video_abierta_en = null where id = ''c0000000-0000-0000-0000-000000000001'''); perform pg_temp.di('un vecino no puede cerrar ni abrir la sala', (select video_abierta_en is not null from public.asambleas where id = a));
  perform pg_temp.di('anon no puede llamar la función', not has_function_privilege('anon', 'public.asamblea_video_entrar(uuid,text)', 'execute'));
end $$;
rollback;
