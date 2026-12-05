-- PASO 2 (junto con la publicación). Cierra el cambio: solo el Presidente aprueba y paga; el comité queda como residente.

-- Solo el Presidente aprueba o rechaza gastos.
drop policy if exists gastos_upd on public.gastos;
create policy gastos_upd on public.gastos for update
  using ((select private.es_presidente(condominio_id)))
  with check ((select private.es_presidente(condominio_id)));

-- Solo el Presidente marca un gasto como pagado.
create or replace function public.gasto_marcar_pagado(p_gasto uuid, p_fecha date, p_cuenta uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare g public.gastos;
begin
  select * into g from public.gastos where id = p_gasto for update;
  if not found or not (select private.es_presidente(g.condominio_id)) then raise exception 'Solo el Presidente marca gastos como pagados'; end if;
  if g.estado <> 'aprobado' then raise exception 'Solo se pagan gastos aprobados'; end if;
  if p_cuenta is not null and not exists (select 1 from public.cuentas where id = p_cuenta and condominio_id = g.condominio_id) then raise exception 'Cuenta inválida'; end if;
  update public.gastos set pagado_en = coalesce(p_fecha, current_date), cuenta_id = coalesce(p_cuenta, cuenta_id) where id = p_gasto;
end $$;

-- Encuestas y cuestionarios: los crea y edita la administración (el comité ya solo consulta).
drop policy if exists encuestas_ins on public.encuestas;
create policy encuestas_ins on public.encuestas for insert
  with check ((creada_por = (select auth.uid())) and (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));
drop policy if exists encuestas_upd on public.encuestas;
create policy encuestas_upd on public.encuestas for update
  using ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));
drop policy if exists cuest_ins on public.cuestionarios;
create policy cuest_ins on public.cuestionarios for insert
  with check ((creado_por = (select auth.uid())) and (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));
drop policy if exists cuest_upd on public.cuestionarios;
create policy cuest_upd on public.cuestionarios for update
  using ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));
drop policy if exists cuest_del on public.cuestionarios;
create policy cuest_del on public.cuestionarios for delete
  using (borrador and (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));

-- Una invitación de comité crea un residente marcado como comité.
create or replace function private.consumir_invitacion(p_user uuid, p_codigo text)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare inv public.invitaciones; ins_id uuid; es_comite boolean;
begin
  select * into inv from public.invitaciones
   where codigo = upper(trim(p_codigo)) and usada_por is null and expira_en > now() for update;
  if not found then return null; end if;
  es_comite := inv.rol = 'comite';
  insert into public.inscripciones (user_id, condominio_id, rol, unidad, estado, comite)
    values (p_user, inv.condominio_id, case when es_comite then 'residente' else inv.rol end, inv.unidad, 'activo', es_comite)
    on conflict do nothing returning id into ins_id;
  if es_comite and ins_id is null then
    update public.inscripciones set comite = true, estado = 'activo'
      where user_id = p_user and condominio_id = inv.condominio_id and rol = 'residente' and unidad is not distinct from inv.unidad
      returning id into ins_id;
  end if;
  update public.invitaciones set usada_por = p_user where id = inv.id;
  return ins_id;
end $$;

-- Las inscripciones de comité que existen pasan a residente con marca de comité.
update public.inscripciones r set comite = true
  from public.inscripciones c
  where c.rol = 'comite' and c.estado = 'activo' and r.rol = 'residente' and r.estado = 'activo'
    and r.user_id = c.user_id and r.condominio_id = c.condominio_id;
delete from public.inscripciones c
  where c.rol = 'comite' and exists (select 1 from public.inscripciones r
    where r.rol = 'residente' and r.user_id = c.user_id and r.condominio_id = c.condominio_id);
update public.inscripciones set rol = 'residente', comite = true where rol = 'comite';

-- La importación desde Excel (gastos que entran ya aprobados) es solo del Presidente.
drop policy if exists gastos_ins on public.gastos;
create policy gastos_ins on public.gastos for insert
  with check ((solicitado_por = (select auth.uid())) and (
    (estado = 'pendiente' and (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])))
    or (origen = 'importacion' and (select private.es_presidente(condominio_id)))));

-- La bitácora de cambios ya no la lee el comité: solo administración, contador y superadministrador.
drop policy if exists auditoria_sel on public.auditoria;
create policy auditoria_sel on public.auditoria for select
  using ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge, 'contador'::public.rol_tge])) or (select private.es_superadmin()));
