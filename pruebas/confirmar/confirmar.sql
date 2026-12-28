-- Reglas de «confirmar con el residente», con datos inventados. Corre después de pruebas/voz/base.sql y la migración.
\set ON_ERROR_STOP 1
create temp table r(n text, ok boolean);
create function pg_temp.dia(n int) returns timestamptz language sql as $$ select (private.hoy_mx() - n + time '12:00') at time zone 'America/Mexico_City' $$;
create function pg_temp.como(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(u, ''), false) $$;
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000000' || x)::uuid from unnest(array['a1','a2','a3','a4','a5']) x on conflict do nothing;
insert into public.condominios(id, nombre) values ('10000000-0000-0000-0000-000000000001', 'Prueba confirmar'), ('10000000-0000-0000-0000-000000000002', 'Otro');
insert into public.inscripciones(user_id, condominio_id, rol, unidad) values
 ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-000000000001','residente','901'),
 ('00000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-000000000001','residente','901'),
 ('00000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-000000000001','residente','902'),
 ('00000000-0000-0000-0000-0000000000a4','10000000-0000-0000-0000-000000000001','administrador',null),
 ('00000000-0000-0000-0000-0000000000a5','10000000-0000-0000-0000-000000000002','residente','901');
create function pg_temp.vis(p_id int, u text, e text, dias int, hasta int default null, c text default '1') returns void language sql as $$
  insert into public.visitas(id, condominio_id, unidad, visitante, tipo, fecha, fecha_hasta, estado, ingreso_en) values
  (('20000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid, ('10000000-0000-0000-0000-00000000000' || c)::uuid, u, 'Visita ' || p_id, 'unica', private.hoy_mx() - dias, private.hoy_mx() + hasta, e, case when e = 'ingreso' then pg_temp.dia(dias) end) $$;
create function pg_temp.paq(p_id int, u text, e text, dias int, m text default 'Paquetería', c text default '1') returns void language sql as $$
  insert into public.paquetes(id, condominio_id, unidad, mensajeria, estado, fecha_estimada, llegada_en, creado_en) values
  (('30000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid, ('10000000-0000-0000-0000-00000000000' || c)::uuid, u, m, e, case when e = 'esperado' then private.hoy_mx() - dias end, case when e = 'recibido' then pg_temp.dia(dias) end, pg_temp.dia(greatest(dias, 0))) $$;
create function pg_temp.v(p_id int) returns public.visitas language sql as $$ select * from public.visitas where id = ('20000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid $$;
create function pg_temp.p(p_id int) returns public.paquetes language sql as $$ select * from public.paquetes where id = ('30000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid $$;
create function pg_temp.avisos(u text) returns bigint language sql as $$ select count(*) from public.notificaciones where user_id = ('00000000-0000-0000-0000-0000000000' || u)::uuid $$;

-- 1. La pregunta
select pg_temp.vis(1,'901','ingreso',1), pg_temp.vis(2,'901','ingreso',0), pg_temp.vis(3,'902','ingreso',1), pg_temp.vis(4,'902','ingreso',1),
  pg_temp.paq(1,'901','recibido',1,'Uno'), pg_temp.paq(2,'901','recibido',0), pg_temp.paq(3,'901','esperado',-2), pg_temp.paq(4,'902','esperado',1), pg_temp.paq(5,'777','recibido',1);
delete from public.notificaciones;
select private.preguntar_a_residentes();
insert into r select 'una visita: un aviso con nombre y fecha límite', exists (select 1 from public.notificaciones where user_id::text like '%a1' and titulo = '¿Tu visita sigue dentro?' and cuerpo like 'Visita 1 entró el %' and cuerpo like '%Contesta a más tardar el ' || to_char(private.hoy_mx() + 2, 'DD/MM') || '%');
insert into r select 'dos visitas de la misma casa: un solo aviso', (select count(*) = 1 from public.notificaciones where user_id::text like '%a3' and titulo like '¿Tu visita%' and cuerpo like 'Hay 2 visitas%');
insert into r select 'aviso de entrega a las dos personas de la casa', pg_temp.avisos('a1') = 2 and pg_temp.avisos('a2') = 2;
insert into r select 'entrega esperada para ayer también se pregunta', exists (select 1 from public.notificaciones where user_id::text like '%a3' and titulo = '¿Recibiste tu entrega?');
insert into r select 'lo de hoy y lo futuro no se pregunta', (pg_temp.v(2)).preguntado_en is null and (pg_temp.p(2)).preguntado_en is null and (pg_temp.p(3)).preguntado_en is null;
insert into r select 'casa sin cuenta: se marca, sin avisar a nadie', (pg_temp.p(5)).preguntado_en is not null;
insert into r select 'a otro condominio no le llega nada', pg_temp.avisos('a5') = 0;
create temp table antes as select count(*) n from public.notificaciones;
select private.preguntar_a_residentes();
insert into r select 'no se pregunta dos veces', (select count(*) from public.notificaciones) = (select n from antes);

-- 2. El plazo: registrada el día D y preguntada en D+1, se cierra en D+4
select pg_temp.vis(10,'901','ingreso',3), pg_temp.vis(11,'901','ingreso',4), pg_temp.vis(12,'901','ingreso',4), pg_temp.vis(13,'901','ingreso',9),
  pg_temp.paq(10,'901','recibido',3), pg_temp.paq(11,'901','recibido',4), pg_temp.paq(12,'777','recibido',4), pg_temp.paq(13,'901','esperado',3), pg_temp.paq(14,'901','esperado',4), pg_temp.paq(15,'901','recibido',9),
  pg_temp.vis(20,'901','pendiente',3), pg_temp.vis(21,'901','pendiente',4), pg_temp.vis(22,'901','pendiente',10,5), pg_temp.vis(23,'901','pendiente',10,-4);
update public.visitas set preguntado_en = pg_temp.dia(2) where id::text ~ '0010$';
update public.visitas set preguntado_en = pg_temp.dia(3) where id::text ~ '0011$';
update public.visitas set preguntado_en = pg_temp.dia(2) where id::text ~ '0013$'; -- se preguntó tarde: hoy es su tercer día
update public.paquetes set preguntado_en = pg_temp.dia(2) where id::text ~ '00(10|13)$';
update public.paquetes set preguntado_en = pg_temp.dia(3) where id::text ~ '00(11|12|14)$';
delete from public.notificaciones;
select private.cerrar_sin_confirmar();
insert into r select 'visita: abierta el tercer día', (pg_temp.v(10)).salida_en is null;
insert into r select 'visita: cerrada después, con comentario', (pg_temp.v(11)).salida_automatica and (pg_temp.v(11)).cierre_comentario = 'Se cierra sin confirmar por residente';
insert into r select 'visita: nunca se cierra sin haber preguntado', (pg_temp.v(12)).salida_en is null;
insert into r select 'visita preguntada tarde: conserva sus 3 días', (pg_temp.v(13)).salida_en is null;
insert into r select 'entrega: abierta el tercer día', (pg_temp.p(10)).estado = 'recibido' and (pg_temp.p(13)).estado = 'esperado';
insert into r select 'entrega recibida: entregada con comentario', (pg_temp.p(11)).estado = 'entregado' and (pg_temp.p(11)).cierre_automatico and (pg_temp.p(11)).cierre_comentario is not null;
insert into r select 'entrega de casa sin cuenta: también se cierra', (pg_temp.p(12)).estado = 'entregado';
insert into r select 'entrega esperada: no recibida con comentario', (pg_temp.p(14)).estado = 'no_recibido' and (pg_temp.p(14)).cierre_comentario is not null;
insert into r select 'entrega sin preguntar: abierta', (pg_temp.p(15)).estado = 'recibido';
insert into r select 'pase sin usar: vence tras 3 días', (pg_temp.v(20)).estado = 'pendiente' and (pg_temp.v(21)).estado = 'vencida' and (pg_temp.v(23)).estado = 'vencida';
insert into r select 'pase recurrente vigente: intacto', (pg_temp.v(22)).estado = 'pendiente';
insert into r select 'cerrar no avisa a nadie', (select count(*) = 0 from public.notificaciones);

-- 3. Lo que contesta la casa
select pg_temp.vis(30,'901','ingreso',4), pg_temp.paq(30,'901','recibido',4), pg_temp.paq(31,'901','recibido',4), pg_temp.paq(32,'901','esperado',4), pg_temp.paq(33,'901','esperado',1);
update public.visitas set preguntado_en = pg_temp.dia(3) where id::text ~ '0030$';
update public.paquetes set preguntado_en = pg_temp.dia(3) where id::text ~ '00(30|31|32)$';
delete from public.notificaciones;
select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
insert into r select 'la pantalla ofrece la visita por confirmar', exists (select 1 from public.visitas_por_confirmar_salida('10000000-0000-0000-0000-000000000001') where visitante = 'Visita 30');
select public.residente_visita_sigue((pg_temp.v(30)).id), public.residente_responde_entrega((pg_temp.p(30)).id, true), public.residente_responde_entrega((pg_temp.p(31)).id, false), public.residente_responde_entrega((pg_temp.p(32)).id, false), public.residente_responde_entrega((pg_temp.p(33)).id, true);
insert into r select 'tras «Sigue dentro» no se repite enseguida', not exists (select 1 from public.visitas_por_confirmar_salida('10000000-0000-0000-0000-000000000001') where visitante = 'Visita 30');
insert into r select 'sí la recibí: entregada sin comentario', (pg_temp.p(30)).estado = 'entregado' and not (pg_temp.p(30)).cierre_automatico and (pg_temp.p(30)).cierre_comentario is null and (pg_temp.p(33)).estado = 'entregado';
insert into r select 'no la tengo: se avisa una vez a administración', (select count(*) = 1 from public.notificaciones where user_id::text like '%a4' and titulo = 'Entrega sin recibir');
select public.residente_responde_entrega((pg_temp.p(31)).id, false);
insert into r select 'repetir la respuesta no repite el aviso', (select count(*) = 1 from public.notificaciones where user_id::text like '%a4' and titulo = 'Entrega sin recibir');
select private.cerrar_sin_confirmar(), private.preguntar_a_residentes();
insert into r select 'visita que sigue dentro: abierta y sin repetir pregunta', (pg_temp.v(30)).salida_en is null and (pg_temp.v(30)).preguntado_en is null;
insert into r select 'no la tengo: no se cierra sola ni se vuelve a preguntar', (pg_temp.p(31)).estado = 'recibido' and (pg_temp.p(31)).preguntado_en is null;
insert into r select 'aún no llega: el plazo empieza de nuevo', (pg_temp.p(32)).estado = 'esperado' and (pg_temp.p(32)).preguntado_en is null;
update public.visitas set sigue_dentro_en = pg_temp.dia(3) where id::text ~ '0030$';
update public.paquetes set sin_recibir_en = pg_temp.dia(3) where id::text ~ '0032$';
select private.preguntar_a_residentes();
insert into r select 'a los 3 días de contestar se pregunta otra vez', (pg_temp.v(30)).preguntado_en is not null and (pg_temp.p(32)).preguntado_en is not null;
update public.paquetes set estado = 'recibido', llegada_en = now() where id::text ~ '0032$';
insert into r select 'al llegar, la pregunta empieza de cero', (pg_temp.p(32)).preguntado_en is null and (pg_temp.p(32)).sin_recibir_en is null;

-- 4. Permisos
create function pg_temp.falla(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return sqlerrm in ('Sin permiso') or sqlstate = '42501'; end $$;
select pg_temp.como('00000000-0000-0000-0000-0000000000a3');
insert into r select 'otra casa no puede contestar', pg_temp.falla(format('select public.residente_responde_entrega(%L, true)', (pg_temp.p(31)).id)) and pg_temp.falla(format('select public.residente_visita_sigue(%L)', (pg_temp.v(30)).id));
select pg_temp.como('00000000-0000-0000-0000-0000000000a5');
insert into r select 'la misma casa de otro condominio tampoco', pg_temp.falla(format('select public.residente_responde_entrega(%L, true)', (pg_temp.p(31)).id));
insert into r select 'funciones internas cerradas a las cuentas', not has_function_privilege('authenticated', 'private.cerrar_sin_confirmar(uuid,date)', 'execute') and not has_function_privilege('authenticated', 'private.preguntar_a_residentes()', 'execute') and not has_function_privilege('anon', 'public.residente_responde_entrega(uuid,boolean)', 'execute');

-- 5. Limpieza única de lo anterior a una fecha, solo en un condominio
select pg_temp.como(null);
select pg_temp.paq(40,'901','recibido',20), pg_temp.paq(41,'901','esperado',20), pg_temp.vis(40,'901','pendiente',20), pg_temp.vis(41,'901','pendiente',20,5), pg_temp.vis(42,'901','ingreso',20), pg_temp.paq(42,'901','recibido',10), pg_temp.paq(43,'901','recibido',20,'Otra','2'), pg_temp.vis(43,'901','pendiente',10);
delete from public.notificaciones;
select private.cerrar_sin_confirmar('10000000-0000-0000-0000-000000000001', private.hoy_mx() - 10);
insert into r select 'limpieza: cierra lo anterior a la fecha', (pg_temp.p(40)).estado = 'entregado' and (pg_temp.p(41)).estado = 'no_recibido' and (pg_temp.v(40)).estado = 'vencida' and (pg_temp.v(42)).salida_automatica;
insert into r select 'limpieza: deja lo de ese día, lo vigente y a otro condominio', (pg_temp.p(42)).estado = 'recibido' and (pg_temp.v(43)).estado = 'pendiente' and (pg_temp.v(41)).estado = 'pendiente' and (pg_temp.p(43)).estado = 'recibido';
insert into r select 'limpieza: sin avisos', (select count(*) = 0 from public.notificaciones);
insert into r select 'limpieza: lo que la casa dijo no tener sigue abierto', (pg_temp.p(31)).estado = 'recibido';

select case when ok then 'ok   ' else 'FALLA ' end || n from r;
