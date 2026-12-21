-- Comunicados programados: se guardan con la fecha y hora de envío y el cron /api/cron/comunicados los publica.
-- Mientras están programados solo los ve la administración (los residentes no, ni por la API).
alter table public.comunicados
  add column if not exists programado_para timestamptz,
  add column if not exists programado_correo boolean not null default false;

create index if not exists comunicados_programados_idx on public.comunicados (programado_para) where programado_para is not null;

drop policy if exists comunicados_sel on public.comunicados;
create policy comunicados_sel on public.comunicados for select to authenticated
  using (
    (programado_para is null and (select private.es_miembro(comunicados.condominio_id)))
    or (select private.es_superadmin())
  );
