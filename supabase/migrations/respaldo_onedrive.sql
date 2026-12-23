-- Respaldo automático en OneDrive (Microsoft Graph). Solo el servidor (service_role) lee y escribe estas tablas.
create table if not exists public.onedrive_conexion (
  id smallint primary key default 1 check (id = 1),
  cuenta text,
  refresh_token text not null,          -- cifrado AES-256-GCM con CREDENCIALES_KEY
  conectado_en timestamptz not null default now(),
  ultimo_excel timestamptz,
  ultimo_intento timestamptz,
  ultimo_resultado jsonb
);
alter table public.onedrive_conexion enable row level security;

-- Archivos ya copiados a OneDrive, para subir cada día solo los nuevos.
create table if not exists public.onedrive_archivos (
  bucket_id text not null,
  nombre text not null,
  subido_en timestamptz not null default now(),
  primary key (bucket_id, nombre)
);
alter table public.onedrive_archivos enable row level security;

-- Archivos pendientes de copiar. Deja fuera las fotos de identificaciones y placas de las visitas (datos personales).
create or replace function public.onedrive_pendientes(p_limite int)
returns table (bucket_id text, nombre text, tamano bigint)
language sql stable security definer set search_path = ''
as $$
  select o.bucket_id, o.name, coalesce((o.metadata->>'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id in ('comunicados', 'documentos', 'estados_bancarios', 'evidencias', 'logos')
    and not (o.bucket_id = 'evidencias' and split_part(o.name, '/', 2) in ('identificaciones', 'placas'))
    and o.name ~ '^[0-9a-f-]{36}/'
    and not exists (select 1 from public.onedrive_archivos a where a.bucket_id = o.bucket_id and a.nombre = o.name)
  order by o.created_at
  limit greatest(1, least(p_limite, 500));
$$;
revoke all on function public.onedrive_pendientes(int) from public, anon, authenticated;
grant execute on function public.onedrive_pendientes(int) to service_role;
