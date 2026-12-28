-- Lo que esta prueba necesita de producción y la base de la voz no trae. Datos inventados.
create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; grant usage on schema extensions to authenticated, service_role;
create schema if not exists storage; create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security; grant usage on schema storage to authenticated; grant select on storage.objects to authenticated;
-- La fecha se puede adelantar: set convenios.hoy = '2027-03-16'
create or replace function private.hoy_mx() returns date language sql stable set search_path to '' as $$ select coalesce(nullif(current_setting('convenios.hoy', true), '')::date, (now() at time zone 'America/Mexico_City')::date) $$;
alter table public.unidades add column if not exists cuota_mensual numeric not null default 0, add column if not exists convenio_pago boolean not null default false, add column if not exists convenio_fondo boolean not null default false;
create table public.contactos_unidad(id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, nombre text not null, tipo text not null default 'propietario', correo text);
create table public.cuotas(id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, residente_id uuid, concepto text not null, monto numeric not null, vence date not null, estado text not null default 'pendiente', folio text,
  pagada_en timestamptz, creado_en timestamptz not null default now(), tipo text not null default 'ordinaria', periodo date, monto_pagado numeric not null default 0, recargo numeric not null default 0, cancelada_en timestamptz, importada boolean not null default false, recargo_condonado boolean not null default false);
create table public.avisos_pago(id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, user_id uuid, monto numeric not null, estado text not null default 'pendiente', creado_en timestamptz not null default now());
create table public.auditoria(id uuid primary key default gen_random_uuid(), condominio_id uuid not null, user_id uuid, entidad text not null, entidad_id text, accion text not null check (accion in ('crear','editar','eliminar','cerrar','reabrir','ingreso')), resumen text not null, detalle jsonb, creado_en timestamptz not null default now());
create table public.cobranza_reglas(condominio_id uuid primary key, recargo_tipo text not null default 'ninguno', recargo_valor numeric not null default 0, dias_gracia int not null default 0, recargo_mes_siguiente_desde date,
  bloqueo_ordinarias_desde date, bloqueo_extraordinarias_desde date, bloqueo_fondo_desde date, bloqueo_fondo_segunda_desde date, bloqueo_fondo_umbral numeric not null default 1000, bloqueo_ordinarias_meses int not null default 1);
create table public.tags_acceso(id uuid primary key default gen_random_uuid(), condominio_id uuid, unidad text, estado text not null default 'activo', sincronizado_hikvision boolean, actualizado_en timestamptz);
create function private.auditar() returns trigger language plpgsql as $$ begin return coalesce(new, old); end $$;
create function private.inscripciones_proteger() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger inscripciones_proteger before insert or update on public.inscripciones for each row execute function private.inscripciones_proteger();
create function private.es_miembro(cid uuid) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo') $$;
create function private.es_presidente(cid uuid) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo' and rol = 'administrador' and presidente) $$;
create function private.es_propietario_de_unidad(cid uuid, u text) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.inscripciones i where i.user_id = (select auth.uid()) and i.condominio_id = cid and i.rol = 'residente' and i.estado = 'activo' and i.unidad = u)
    and exists (select 1 from public.contactos_unidad c where c.condominio_id = cid and c.unidad = u and c.tipo = 'propietario' and lower(c.correo) = lower((select email from auth.users where id = (select auth.uid())))) $$;
create function public.fn_sincronizar_tags_unidad(p_condominio uuid, p_unidad text) returns void language plpgsql security definer set search_path to '' as $$
declare v boolean; begin
  select (b.por_morosidad or b.por_fondo) into v from private.bloqueo_unidad(p_condominio, p_unidad) b;
  update public.tags_acceso set estado = case when coalesce(v, false) then 'suspendido' else 'activo' end where condominio_id = p_condominio and unidad = p_unidad and estado <> 'inactivo';
end $$;
create function public.fn_sincronizar_tags_por_morosidad() returns trigger language plpgsql security definer set search_path to '' as $$ begin perform public.fn_sincronizar_tags_unidad(new.condominio_id, new.unidad); return null; end $$;
create trigger trg_morosidad_tags_acceso after insert or update on public.cuotas for each row execute function public.fn_sincronizar_tags_por_morosidad();
