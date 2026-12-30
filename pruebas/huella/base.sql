-- Lo mínimo de Condomia para entrar: cuentas, roles y condominio. Datos inventados. auth.* lo crea Supabase Auth de verdad al arrancar.
create schema private;
grant usage on schema public, private to anon, authenticated, service_role;
create type public.rol_tge as enum ('administrador','vigilante','residente','comite','proveedor','contador');
create type public.estado_inscripcion as enum ('invitado','activo','revocado');
create table public.condominios (id uuid primary key, nombre text, estatus text default 'activo', modulos jsonb default '{}', logo_ruta text);
create table public.perfiles (id uuid primary key references auth.users(id) on delete cascade, nombre text, es_superadmin boolean not null default false);
create table public.inscripciones (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, condominio_id uuid, rol public.rol_tge, unidad text, estado public.estado_inscripcion default 'activo', presidente boolean default false, comite boolean default false, secretario boolean default false);
create table public.notificaciones (id uuid primary key default gen_random_uuid(), user_id uuid, titulo text, cuerpo text, url text, leida_en timestamptz, creado_en timestamptz default now());
create function public.registrar_ingreso(p_inscripcion uuid) returns void language sql as $$ select $$;
grant select on all tables in schema public to authenticated, anon;
insert into public.condominios (id, nombre) values ('10000000-0000-0000-0000-000000000001', 'Condominio Inventado');
