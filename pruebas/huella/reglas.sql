-- Cuándo se quitan las llaves. Se corre después de la migración; no deja nada (rollback).
begin;
create temp table t(n text, ok boolean);
create function pg_temp.persona(p uuid, superadmin boolean, roles text[]) returns void language plpgsql as $$ declare r text; begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, last_sign_in_at) values (p, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p || '@ejemplo.test', 'una', now());
  insert into public.perfiles values (p, 'Persona', superadmin);
  foreach r in array roles loop insert into public.inscripciones (user_id, condominio_id, rol) values (p, '10000000-0000-0000-0000-000000000001', r::public.rol_tge); end loop;
  insert into auth.webauthn_credentials (user_id, credential_id, public_key) values (p, decode(replace(p::text, '-', ''), 'hex'), '\x01'); end $$;
create function pg_temp.hay(p uuid) returns boolean language sql as $$ select exists (select 1 from auth.webauthn_credentials where user_id = p) $$;
select pg_temp.persona(('a0000000-0000-0000-0000-00000000000' || x.n)::uuid, x.s, x.r) from (values
  (1, false, array['residente']), (2, false, array['residente','administrador']), (3, true, array['administrador','vigilante']), (4, false, array['residente']), (5, false, array['residente']), (6, false, array['residente'])) x(n, s, r);
update auth.users set last_sign_in_at = now(), encrypted_password = encrypted_password where id::text like 'a0000000%1';
insert into t values ('iniciar sesión no quita la llave', pg_temp.hay('a0000000-0000-0000-0000-000000000001'));
update auth.users set encrypted_password = 'otra' where id::text like 'a0000000%1';
insert into t values ('cambiar la contraseña la quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000001')), ('  y no toca las de los demás', pg_temp.hay('a0000000-0000-0000-0000-000000000002'));
update public.inscripciones set estado = 'revocado' where user_id::text like 'a0000000%2' and rol = 'administrador';
insert into t values ('perder uno de dos accesos no la quita', pg_temp.hay('a0000000-0000-0000-0000-000000000002'));
update public.inscripciones set estado = 'revocado' where user_id::text like 'a0000000%2';
insert into t values ('perder el último acceso la quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000002'));
update public.inscripciones set unidad = '9' where user_id::text like 'a0000000%4';
insert into t values ('cambiar de casa no la quita', pg_temp.hay('a0000000-0000-0000-0000-000000000004'));
insert into public.inscripciones (user_id, condominio_id, rol) values ('a0000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'vigilante');
insert into t values ('volverse vigilante la quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000004'));
delete from public.inscripciones where user_id::text like 'a0000000%5';
insert into t values ('borrar su acceso la quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000005'));
update public.inscripciones set estado = 'activo' where user_id::text like 'a0000000%3';
insert into t values ('el superadministrador la conserva aunque tenga rol de vigilante', pg_temp.hay('a0000000-0000-0000-0000-000000000003'));
update auth.users set encrypted_password = 'otra' where id::text like 'a0000000%3';
insert into t values ('  pero al cambiar su contraseña también se quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000003'));
delete from auth.users where id::text like 'a0000000%6';
insert into t values ('eliminar la cuenta la quita', not pg_temp.hay('a0000000-0000-0000-0000-000000000006'));
-- Como lo hace Supabase Auth: su propio usuario de la base cambia la contraseña.
update public.inscripciones set estado = 'activo' where user_id::text like 'a0000000%1';
insert into auth.webauthn_credentials (user_id, credential_id, public_key) values ('a0000000-0000-0000-0000-000000000001', '\x99', '\x01');
set local role supabase_auth_admin;
update auth.users set encrypted_password = 'otra más' where id::text like 'a0000000%1';
reset role;
insert into t values ('también cuando la cambia Supabase Auth', not pg_temp.hay('a0000000-0000-0000-0000-000000000001'));
insert into t select 'nadie puede llamar la función desde la aplicación', not has_function_privilege('authenticated', 'private.huella_quitar_por_contrasena()', 'execute');
do $$ begin insert into auth.webauthn_credentials (user_id, credential_id, public_key) values ('a0000000-0000-0000-0000-000000000004', '\x98', '\x01');
  insert into t values ('un vigilante no puede crear una llave', false); exception when raise_exception then insert into t values ('un vigilante no puede crear una llave', true); end $$;
alter table auth.webauthn_credentials rename to otra_tabla;
update auth.users set encrypted_password = 'y otra' where id::text like 'a0000000%1';
insert into t values ('si Supabase mueve su tabla, la contraseña se puede cambiar', (select encrypted_password = 'y otra' from auth.users where id::text like 'a0000000%1'));
select case when ok then 'ok  ' else 'FALLA ' end || n from t;
rollback;
