-- Lo que las pantallas leen y preparar.sh no trae. Datos inventados; se corre después de preparar.sh.
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('prueba.uid', true), ''), current_setting('request.jwt.claim.sub', true)), '')::uuid $$;
alter table public.cuotas add if not exists vence_efectiva date;
alter table public.condominios add if not exists modulos jsonb default '{}', add if not exists logo_ruta text;
alter table public.inscripciones add if not exists id uuid default gen_random_uuid(), add if not exists presidente boolean default false, add if not exists secretario boolean default false;
create table if not exists public.perfiles (id uuid, nombre text, es_superadmin boolean default false);
create or replace function public.mi_contacto(p_condominio uuid, p_unidad text) returns table(tipo text, telefono text, celular text, confirmado boolean) language sql as $$ select 'propietario', null::text, '4420000000', true $$;
create table public.tags_rfid (id uuid default gen_random_uuid(), condominio_id uuid, unidad text, estado text);
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n;
insert into public.perfiles select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'Persona ' || n from generate_series(1, 3) n;
insert into public.condominios(id, nombre) values ('00000000-0000-0000-0000-0000000000c1', 'Condominio Demo');
insert into public.inscripciones(id, user_id, condominio_id, rol, unidad) select ('20000000-0000-0000-0000-00000000000' || n)::uuid, ('00000000-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-0000000000c1', case when n = 1 then 'administrador' else 'residente' end::public.rol_tge, case when n > 1 then n::text end from generate_series(1, 3) n;
insert into public.unidades(condominio_id, numero, cuota_mensual, propietario) select '00000000-0000-0000-0000-0000000000c1', n::text, 1250, 'Dueño ' || n from generate_series(1, 3) n;
insert into public.cobranza_reglas(condominio_id) values ('00000000-0000-0000-0000-0000000000c1');
insert into public.cuentas(id, condominio_id, nombre) values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000c1', 'Banco');
update private.reloj set hoy = '2027-01-02';
select private.generar_cuotas_mes_core('00000000-0000-0000-0000-0000000000c1', '2027-01-01', 10, 'ordinaria', null);
grant all on all tables in schema public to authenticated, service_role; grant usage on schema auth, private, public to authenticated, service_role;
grant execute on all functions in schema public to authenticated; grant execute on all functions in schema private to authenticated;
