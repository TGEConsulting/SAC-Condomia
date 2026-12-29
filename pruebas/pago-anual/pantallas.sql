-- Lo que las pantallas leen y base.sql no trae. Datos inventados; se corre después de preparar.sh.
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('prueba.uid', true), ''), current_setting('request.jwt.claim.sub', true)), '')::uuid $$;
alter table public.condominios add modulos jsonb default '{}', add logo_ruta text;
alter table public.inscripciones add id uuid default gen_random_uuid(), add presidente boolean default false, add secretario boolean default false;
alter table public.cuotas add vence_efectiva date;
create table public.perfiles (id uuid, nombre text, es_superadmin boolean default false);
create function public.mi_contacto(p_condominio uuid, p_unidad text) returns table(tipo text, telefono text, celular text, confirmado boolean) language sql as $$ select case when p_unidad = '9' then 'inquilino' else 'propietario' end, null, '4420000000', true $$;
grant all on all tables in schema public to authenticated; grant usage on schema auth to authenticated; grant execute on all functions in schema private to authenticated;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 9) n;
insert into public.perfiles select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'Persona ' || n from generate_series(1, 9) n;
insert into public.condominios(id, nombre) values ('00000000-0000-0000-0000-0000000000c1', 'Condominio Demo');
insert into public.inscripciones(id, user_id, condominio_id, rol, unidad) select ('20000000-0000-0000-0000-00000000000' || n)::uuid, ('00000000-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-0000000000c1', case when n = 1 then 'administrador' else 'residente' end::public.rol_tge, case when n > 1 then n::text end from generate_series(1, 9) n;
insert into public.unidades(condominio_id, numero, cuota_mensual, propietario) select '00000000-0000-0000-0000-0000000000c1', n::text, 1250, 'Dueño ' || n from generate_series(1, 9) n;
insert into public.cobranza_reglas(condominio_id) values ('00000000-0000-0000-0000-0000000000c1');
select private.generar_cuotas_mes_core('00000000-0000-0000-0000-0000000000c1', '2027-01-01', 10, 'ordinaria', null);
insert into public.saldos_favor(condominio_id, unidad, monto, creado_en, ingreso_registrado) values ('00000000-0000-0000-0000-0000000000c1', '3', 13583.35, '2026-12-12 18:00Z', true), ('00000000-0000-0000-0000-0000000000c1', '4', 13000, '2026-12-20 18:00Z', true);
