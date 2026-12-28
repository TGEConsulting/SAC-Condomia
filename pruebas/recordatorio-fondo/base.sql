-- Lo que esta prueba necesita de producción y las otras bases no traen.
create table public.envios_recordatorio_fondo(id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, correos int not null default 0, notificados int not null default 0, creado_en timestamptz not null default now(), conceptos text[] not null default '{fondo}');
alter table public.envios_recordatorio_fondo enable row level security;
alter table public.condominios add column if not exists correo_respuesta text;
grant all on all tables in schema public to service_role;
grant select, update on public.cobranza_reglas to authenticated;
drop policy if exists reglas_adm on public.cobranza_reglas;
create policy reglas_adm on public.cobranza_reglas for all to authenticated using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]))) with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));
create or replace function public.unidades_bloqueadas(p_condominio uuid) returns table(unidad text, propietario text, meses_adeudo integer, saldo_morosidad numeric, saldo_fondo numeric, por_morosidad boolean, por_fondo boolean, fondo_desde date, moroso boolean, convenio boolean, fondo_vencido boolean, convenio_fondo boolean)
 language plpgsql stable security definer set search_path to '' as $$ begin
  if not private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[]) then raise exception 'No autorizado'; end if;
  return query select u.numero, u.propietario, b.meses_adeudo, b.saldo_morosidad, b.saldo_fondo, b.por_morosidad, b.por_fondo, b.fondo_desde, b.moroso, b.convenio, b.fondo_vencido, b.convenio_fondo
  from public.unidades u cross join lateral private.bloqueo_unidad(p_condominio, u.numero) b where u.condominio_id = p_condominio and (b.moroso or b.fondo_desde is not null) order by u.numero::int;
end $$;
