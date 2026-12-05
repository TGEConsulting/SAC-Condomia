-- Programa de gastos: gastos que se repiten cada mes (servicios, nómina, mantenimiento fijo).
create table if not exists public.gastos_programados (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  concepto text not null check (char_length(concepto) between 3 and 160),
  monto numeric not null check (monto > 0),
  dia smallint not null check (dia between 1 and 31),
  categoria_id uuid references public.categorias_gasto(id) on delete set null,
  cuenta_id uuid references public.cuentas(id) on delete set null,
  proveedor text,
  activo boolean not null default true,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now()
);
create index if not exists gastos_programados_condominio_idx on public.gastos_programados (condominio_id);
create index if not exists gastos_programados_categoria_idx on public.gastos_programados (categoria_id);
create index if not exists gastos_programados_cuenta_idx on public.gastos_programados (cuenta_id);

alter table public.gastos_programados enable row level security;

drop policy if exists gastos_prog_sel on public.gastos_programados;
create policy gastos_prog_sel on public.gastos_programados for select
  using ((select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin()));
drop policy if exists gastos_prog_ins on public.gastos_programados;
create policy gastos_prog_ins on public.gastos_programados for insert
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));
drop policy if exists gastos_prog_upd on public.gastos_programados;
create policy gastos_prog_upd on public.gastos_programados for update
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])))
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));

-- Cada gasto registrado desde el programa recuerda de cuál salió; solo uno vigente por mes.
alter table public.gastos add column if not exists programado_id uuid references public.gastos_programados(id) on delete set null;
create unique index if not exists gastos_programado_mes_key
  on public.gastos (programado_id, ((extract(year from fecha) * 100 + extract(month from fecha))::int))
  where programado_id is not null and estado <> 'rechazado';

-- hyperactivo7@gmail.com: rol de contador (solo lectura) en Bosque de Ahuehuetes.
insert into public.inscripciones (user_id, condominio_id, rol, estado)
  values ('c78d86cc-033d-4b51-8d6e-03347a4420ae', '854207ee-ecb2-439e-898a-37617979ec7c', 'contador', 'activo')
  on conflict do nothing;
