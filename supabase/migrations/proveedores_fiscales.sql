-- Aditivo: datos fiscales y bancarios del proveedor, y proveedor del catálogo en el programa de gastos.
-- Van en tabla aparte porque el catálogo de proveedores lo lee vigilancia; los datos bancarios solo la administración.
create table if not exists public.proveedores_fiscales (
  proveedor_id uuid primary key references public.proveedores_autorizados(id) on delete cascade,
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  razon_social text check (char_length(razon_social) <= 160),
  rfc text check (rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
  banco text check (char_length(banco) <= 80),
  titular text check (char_length(titular) <= 160),
  clabe text check (clabe ~ '^[0-9]{18}$'),
  cuenta text check (char_length(cuenta) <= 30),
  constancia_fiscal text,
  opinion_cumplimiento text,
  caratula_bancaria text,
  actualizado_en timestamptz not null default now()
);
create index if not exists proveedores_fiscales_condominio_idx on public.proveedores_fiscales (condominio_id);

alter table public.proveedores_fiscales enable row level security;

drop policy if exists provfis_sel on public.proveedores_fiscales;
create policy provfis_sel on public.proveedores_fiscales for select
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])) or (select private.es_superadmin()));
drop policy if exists provfis_ins on public.proveedores_fiscales;
create policy provfis_ins on public.proveedores_fiscales for insert
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));
drop policy if exists provfis_upd on public.proveedores_fiscales;
create policy provfis_upd on public.proveedores_fiscales for update
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])))
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));

-- Los documentos viven en el bucket privado «evidencias»; solo los ve quien puede leer la fila que los referencia.
drop policy if exists evidencias_sel_provfis on storage.objects;
create policy evidencias_sel_provfis on storage.objects for select
  using (bucket_id = 'evidencias' and exists (
    select 1 from public.proveedores_fiscales f
    where objects.name in (f.constancia_fiscal, f.opinion_cumplimiento, f.caratula_bancaria)
  ));

-- El gasto programado apunta al proveedor del catálogo (el texto «proveedor» se conserva para los recibos).
alter table public.gastos_programados
  add column if not exists proveedor_id uuid references public.proveedores_autorizados(id) on delete set null;
create index if not exists gastos_programados_proveedor_idx on public.gastos_programados (proveedor_id) where proveedor_id is not null;

revoke all on public.proveedores_fiscales from anon;
