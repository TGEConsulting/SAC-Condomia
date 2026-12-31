-- Asambleas como están en producción (31 dic 2026), sobre pruebas/voz/base.sql. Datos inventados.
create table public.documentos(id uuid primary key default gen_random_uuid(), condominio_id uuid, categoria text, titulo text, ruta text, creado_en timestamptz default now());
create table public.asambleas(id uuid primary key default gen_random_uuid(), condominio_id uuid not null references public.condominios(id) on delete cascade, titulo text not null, tipo text not null default 'ordinaria' check (tipo in ('ordinaria','extraordinaria')), fecha timestamptz not null, lugar text, descripcion text, quorum_pct numeric not null default 50 check (quorum_pct >= 1 and quorum_pct <= 100), estado text not null default 'programada' check (estado in ('programada','en_curso','cerrada','cancelada')), acta_documento uuid references public.documentos(id) on delete set null, creado_por uuid, creado_en timestamptz not null default now());
create table public.asamblea_puntos(id uuid primary key default gen_random_uuid(), asamblea_id uuid not null references public.asambleas(id) on delete cascade, orden int not null default 1, titulo text not null, descripcion text, votacion boolean not null default false, abierta boolean not null default false, cerrado boolean not null default false, resultado text);
create table public.asamblea_asistencia(asamblea_id uuid not null references public.asambleas(id) on delete cascade, unidad text not null, asistente text, presencial boolean not null default false, registrado_por uuid, creado_en timestamptz not null default now(), primary key (asamblea_id, unidad));
create table public.asamblea_votos(punto_id uuid not null references public.asamblea_puntos(id) on delete cascade, unidad text not null, voto text not null check (voto in ('favor','contra','abstencion')), registrado_por uuid, creado_en timestamptz not null default now(), primary key (punto_id, unidad));
create function private.es_miembro(cid uuid) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo') $$;
alter table public.documentos enable row level security; alter table public.asambleas enable row level security; alter table public.asamblea_puntos enable row level security; alter table public.asamblea_asistencia enable row level security; alter table public.asamblea_votos enable row level security;
create policy asambleas_adm on public.asambleas for all to authenticated using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]))) with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));
create policy asambleas_sel on public.asambleas for select to authenticated using ((select private.es_miembro(condominio_id)) or (select private.es_superadmin()));
create policy puntos_adm on public.asamblea_puntos for all to authenticated using (exists (select 1 from public.asambleas a where a.id = asamblea_id and (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[]))));
create policy puntos_sel on public.asamblea_puntos for select to authenticated using (exists (select 1 from public.asambleas a where a.id = asamblea_id and (select private.es_miembro(a.condominio_id))));
create policy asistencia_adm on public.asamblea_asistencia for all to authenticated using (exists (select 1 from public.asambleas a where a.id = asamblea_id and (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[]))));
create policy asistencia_sel on public.asamblea_asistencia for select to authenticated using (exists (select 1 from public.asambleas a where a.id = asamblea_id and ((select private.tiene_rol(a.condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_residente_de_unidad(a.condominio_id, asamblea_asistencia.unidad)))));
create policy votos_adm on public.asamblea_votos for all to authenticated using (exists (select 1 from public.asamblea_puntos p join public.asambleas a on a.id = p.asamblea_id where p.id = punto_id and (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[]))));
create policy votos_sel on public.asamblea_votos for select to authenticated using (exists (select 1 from public.asamblea_puntos p join public.asambleas a on a.id = p.asamblea_id where p.id = punto_id and ((select private.tiene_rol(a.condominio_id, array['administrador','comite']::public.rol_tge[])) or (select private.es_residente_de_unidad(a.condominio_id, asamblea_votos.unidad)))));
create policy unidades_sel on public.unidades for select to authenticated using ((select private.es_miembro(condominio_id)));

create function public.confirmar_asistencia(p_asamblea uuid, p_unidad text, p_asistente text) returns void language plpgsql security definer set search_path to '' as $$
declare a public.asambleas;
begin
  select * into a from public.asambleas where id = p_asamblea;
  if not found then raise exception 'Asamblea no encontrada'; end if;
  if not (select private.es_residente_de_unidad(a.condominio_id, p_unidad)) then raise exception 'Sin permiso'; end if;
  if a.estado not in ('programada','en_curso') then raise exception 'La asamblea ya no recibe confirmaciones.'; end if;
  insert into public.asamblea_asistencia (asamblea_id, unidad, asistente, presencial, registrado_por)
  values (p_asamblea, p_unidad, nullif(trim(p_asistente), ''), false, (select auth.uid())) on conflict (asamblea_id, unidad) do nothing;
end $$;
create function public.votar(p_punto uuid, p_unidad text, p_voto text) returns void language plpgsql security definer set search_path to '' as $$
declare p public.asamblea_puntos; a public.asambleas;
begin
  select * into p from public.asamblea_puntos where id = p_punto;
  if not found then raise exception 'Punto no encontrado'; end if;
  select * into a from public.asambleas where id = p.asamblea_id;
  if not (select private.es_residente_de_unidad(a.condominio_id, p_unidad)) then raise exception 'Sin permiso'; end if;
  if p_voto not in ('favor','contra','abstencion') then raise exception 'Voto inválido'; end if;
  if a.estado <> 'en_curso' or not p.votacion or not p.abierta or p.cerrado then raise exception 'La votación de este punto no está abierta.'; end if;
  if not exists (select 1 from public.asamblea_asistencia where asamblea_id = a.id and unidad = p_unidad) then raise exception 'Confirma primero la asistencia de tu unidad.'; end if;
  insert into public.asamblea_votos (punto_id, unidad, voto, registrado_por) values (p_punto, p_unidad, p_voto, (select auth.uid()))
  on conflict (punto_id, unidad) do update set voto = excluded.voto, registrado_por = excluded.registrado_por, creado_en = now();
end $$;
create function public.resultados_punto(p_punto uuid) returns table(favor bigint, contra bigint, abstencion bigint) language plpgsql stable security definer set search_path to '' as $$
declare p public.asamblea_puntos; a public.asambleas;
begin
  select * into p from public.asamblea_puntos where id = p_punto;
  if not found then raise exception 'Punto no encontrado'; end if;
  select * into a from public.asambleas where id = p.asamblea_id;
  if not (select private.es_miembro(a.condominio_id)) then raise exception 'Sin permiso'; end if;
  if not p.cerrado and not (select private.tiene_rol(a.condominio_id, array['administrador','comite']::public.rol_tge[])) then raise exception 'Los resultados se publican al cerrar la votación.'; end if;
  return query select count(*) filter (where v.voto = 'favor'), count(*) filter (where v.voto = 'contra'), count(*) filter (where v.voto = 'abstencion') from public.asamblea_votos v where v.punto_id = p_punto;
end $$;
create function public.cerrar_votacion(p_punto uuid) returns text language plpgsql security definer set search_path to '' as $$
declare p public.asamblea_puntos; a public.asambleas; f bigint; c bigint; res text;
begin
  select * into p from public.asamblea_puntos where id = p_punto for update;
  if not found then raise exception 'Punto no encontrado'; end if;
  select * into a from public.asambleas where id = p.asamblea_id;
  if not (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  select count(*) filter (where voto = 'favor'), count(*) filter (where voto = 'contra') into f, c from public.asamblea_votos where punto_id = p_punto;
  res := case when f > c then 'Aprobado' when c > f then 'Rechazado' else 'Empate' end;
  update public.asamblea_puntos set abierta = false, cerrado = true, resultado = res where id = p_punto;
  return res;
end $$;
