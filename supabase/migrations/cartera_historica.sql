-- Meses de cartera anteriores al primer mes completo de cobranza en Condomia, tomados de los cortes de morosidad de ese momento.
-- No guarda el cierre: es el inicio del mes siguiente, y la diferencia se reporta como ajuste.
create table if not exists public.cartera_historica (
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  inicio numeric(12,2) not null check (inicio >= 0),
  nuevo numeric(12,2) not null check (nuevo >= 0),
  recuperado numeric(12,2) not null check (recuperado >= 0),
  -- Partes ya explicadas del ajuste (positivo: baja lo vencido); el resto queda como diferencia sin recibo.
  recargos numeric(12,2) not null default 0,
  centavos numeric(12,2) not null default 0,
  casas jsonb check (casas is null or jsonb_typeof(casas) = 'array'),
  creado_en timestamptz not null default now(),
  primary key (condominio_id, mes)
);
comment on column public.cartera_historica.casas is 'Detalle por casa [{unidad, inicio, nuevo, recuperado}]; null si el corte no lo trae';
alter table public.cartera_historica enable row level security;
revoke all on public.cartera_historica from anon, authenticated;
grant select on public.cartera_historica to authenticated;
grant all on public.cartera_historica to service_role;
drop policy if exists cartera_historica_sel on public.cartera_historica;
create policy cartera_historica_sel on public.cartera_historica for select to authenticated
  using ((select private.tiene_rol(condominio_id, array['administrador', 'comite', 'contador']::public.rol_tge[])) or (select private.es_superadmin()));
