-- Cuota de reservación automática y reembolso al entregar el área común.
-- 1) Cada área tiene su cuota y cuánto se reembolsa. $0 = el área no genera cuota.
alter table public.areas_reservables
  add column if not exists cuota numeric not null default 3200,
  add column if not exists reembolso numeric not null default 2000;
alter table public.areas_reservables drop constraint if exists areas_reservables_montos;
alter table public.areas_reservables add constraint areas_reservables_montos check (cuota >= 0 and reembolso >= 0 and reembolso <= cuota);

-- 2) La reservación recuerda su cuota y el estado de su reembolso.
alter table public.reservaciones
  add column if not exists cuota_id uuid references public.cuotas(id) on delete set null,
  add column if not exists reembolso numeric not null default 0,
  add column if not exists entrega_reportada_en timestamptz,
  add column if not exists entrega_nota text,
  add column if not exists reembolso_estado text,
  add column if not exists reembolso_autorizado numeric,
  add column if not exists reembolso_resuelto_en timestamptz,
  add column if not exists reembolso_motivo text,
  add column if not exists saldo_favor_id uuid references public.saldos_favor(id) on delete set null,
  add column if not exists reembolso_devuelto numeric,
  add column if not exists reembolso_devuelto_en timestamptz;
alter table public.reservaciones drop constraint if exists reservaciones_reembolso_estado;
alter table public.reservaciones add constraint reservaciones_reembolso_estado check (reembolso_estado is null or reembolso_estado in ('autorizado', 'retenido'));
create index if not exists reservaciones_cuota_idx on public.reservaciones (cuota_id) where cuota_id is not null;

-- 3) Dinero devuelto al residente: sale del banco y se resta de los ingresos.
create table if not exists public.devoluciones (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  reservacion_id uuid references public.reservaciones(id) on delete set null,
  saldo_favor_id uuid references public.saldos_favor(id) on delete set null,
  monto numeric not null check (monto > 0),
  fecha date not null,
  cuenta_id uuid references public.cuentas(id) on delete set null,
  referencia text,
  concepto text not null,
  registrado_por uuid,
  creado_en timestamptz not null default now()
);
create index if not exists devoluciones_condominio_fecha_idx on public.devoluciones (condominio_id, fecha);
alter table public.devoluciones enable row level security;
drop policy if exists devoluciones_sel on public.devoluciones;
create policy devoluciones_sel on public.devoluciones for select
  using ((select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin()));

-- 4) Al apartar se crea la cuota; al cancelar o rechazar el apartado, la cuota sin pagos se cancela.
create or replace function private.reservaciones_cuota()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare a record; q uuid; v date;
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'solicitada' or new.unidad is null then return null; end if;
    select ar.cuota, ar.reembolso into a from public.areas_reservables ar
      where ar.condominio_id = new.condominio_id and ar.nombre = new.area limit 1;
    if not found or coalesce(a.cuota, 0) <= 0 then return null; end if;
    v := greatest(private.hoy_mx(), new.fecha - 5);
    insert into public.cuotas (condominio_id, unidad, concepto, monto, vence, periodo, tipo)
      values (new.condominio_id, new.unidad, 'Reservación de ' || new.area || ' · ' || to_char(new.fecha, 'DD/MM/YYYY'), a.cuota, v, date_trunc('month', v)::date, 'extraordinaria')
      returning id into q;
    update public.reservaciones set cuota_id = q, reembolso = least(a.reembolso, a.cuota) where id = new.id;
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado and new.estado in ('rechazada', 'cancelada') and new.cuota_id is not null then
    update public.cuotas set estado = 'cancelada', cancelada_en = now(), cancelada_por = (select auth.uid()),
        cancelada_motivo = 'Apartado de área común ' || case new.estado when 'rechazada' then 'rechazado' else 'cancelado' end
      where id = new.cuota_id and monto_pagado = 0 and estado <> 'cancelada';
  end if;
  return null;
end $$;

drop trigger if exists reservaciones_cuota on public.reservaciones;
create trigger reservaciones_cuota after insert or update of estado on public.reservaciones
  for each row execute function private.reservaciones_cuota();

-- 5) Al quedar pagada la cuota, el apartado pasa a reservado.
create or replace function private.cuotas_reservar()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.estado = 'pagada' and old.estado is distinct from 'pagada' then
    update public.reservaciones set estado = 'aprobada' where cuota_id = new.id and estado = 'solicitada';
  end if;
  return null;
exception when others then return null;
end $$;

drop trigger if exists cuotas_reservar on public.cuotas;
create trigger cuotas_reservar after update of estado on public.cuotas
  for each row execute function private.cuotas_reservar();

-- 6) El residente reporta que ya entregó el área.
create or replace function public.reportar_entrega_area(p_id uuid, p_nota text default null)
 returns void language plpgsql security definer set search_path to ''
as $$
declare r public.reservaciones;
begin
  update public.reservaciones v
     set entrega_reportada_en = now(), entrega_nota = nullif(left(btrim(coalesce(p_nota, '')), 300), '')
   where v.id = p_id and v.residente_id = (select auth.uid()) and private.es_miembro(v.condominio_id)
     and v.estado = 'aprobada' and v.fecha <= private.hoy_mx() and v.entrega_reportada_en is null and v.reembolso_estado is null
  returning v.* into r;
  if not found then raise exception 'Todavía no se puede reportar la entrega de esta reservación.' using errcode = 'P0001'; end if;
  perform private.avisar_roles(r.condominio_id, array['administrador'], 'Área común entregada: revisa el reembolso',
    r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || ' · unidad ' || coalesce(r.unidad, '?'), '/admin/reservaciones');
end $$;
revoke all on function public.reportar_entrega_area(uuid, text) from public, anon;
grant execute on function public.reportar_entrega_area(uuid, text) to authenticated;

-- 7) El administrador revisa la entrega: autoriza el reembolso (queda como saldo a favor) o lo retiene.
create or replace function public.resolver_entrega_area(p_id uuid, p_monto numeric, p_motivo text default null)
 returns void language plpgsql security definer set search_path to ''
as $$
declare r public.reservaciones; c public.cuotas; m numeric; mot text; s uuid;
begin
  select * into r from public.reservaciones where id = p_id for update;
  if not found or not (select private.tiene_rol(r.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso' using errcode = 'P0001'; end if;
  if r.estado <> 'aprobada' or r.fecha > private.hoy_mx() then raise exception 'Solo se revisa la entrega de reservaciones que ya se llevaron a cabo.' using errcode = 'P0001'; end if;
  if r.reembolso_estado is not null then raise exception 'La entrega de esta reservación ya fue revisada.' using errcode = 'P0001'; end if;
  if r.cuota_id is null or r.reembolso <= 0 then raise exception 'Esta reservación no tiene reembolso.' using errcode = 'P0001'; end if;
  select * into c from public.cuotas where id = r.cuota_id;
  if not found or c.estado <> 'pagada' then raise exception 'La cuota de esta reservación no está pagada.' using errcode = 'P0001'; end if;
  m := round(coalesce(p_monto, -1), 2);
  if m < 0 or m > r.reembolso + 0.009 then raise exception 'El reembolso debe estar entre $0 y $%.', to_char(r.reembolso, 'FM999,999,990.00') using errcode = 'P0001'; end if;
  mot := nullif(left(btrim(coalesce(p_motivo, '')), 300), '');
  if m < r.reembolso - 0.009 and mot is null then raise exception 'Escribe el motivo por el que se retiene el reembolso.' using errcode = 'P0001'; end if;
  if m > 0 then
    insert into public.saldos_favor (condominio_id, unidad, monto, origen_folio, nota, ingreso_registrado)
      values (r.condominio_id, c.unidad, m, c.folio, 'Reembolso por entrega de ' || r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY'), true)
      returning id into s;
  end if;
  update public.reservaciones set reembolso_estado = case when m > 0 then 'autorizado' else 'retenido' end,
    reembolso_autorizado = m, reembolso_resuelto_en = now(), reembolso_motivo = mot, saldo_favor_id = s where id = r.id;
  perform private.notificar_usuario(r.residente_id, r.condominio_id,
    case when m > 0 then 'Reembolso autorizado' else 'Reembolso retenido' end,
    r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || case when m > 0 then ' · $' || to_char(m, 'FM999,999,990.00') || ' quedaron como saldo a favor de tu unidad.' else '' end
      || coalesce(' ' || mot, ''), '/residente/comunidad');
end $$;
revoke all on function public.resolver_entrega_area(uuid, numeric, text) from public, anon;
grant execute on function public.resolver_entrega_area(uuid, numeric, text) to authenticated;

-- 8) El administrador registra que ya devolvió el dinero: se consume el saldo a favor y sale del banco.
create or replace function public.registrar_devolucion_reserva(p_id uuid, p_fecha date, p_cuenta uuid, p_referencia text default null)
 returns numeric language plpgsql security definer set search_path to ''
as $$
declare r public.reservaciones; s public.saldos_favor; disp numeric; f date := coalesce(p_fecha, private.hoy_mx());
begin
  select * into r from public.reservaciones where id = p_id for update;
  if not found or not (select private.tiene_rol(r.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso' using errcode = 'P0001'; end if;
  if r.reembolso_estado is distinct from 'autorizado' or r.saldo_favor_id is null then raise exception 'Esta reservación no tiene un reembolso autorizado.' using errcode = 'P0001'; end if;
  if r.reembolso_devuelto_en is not null then raise exception 'La devolución de esta reservación ya está registrada.' using errcode = 'P0001'; end if;
  if f > private.hoy_mx() then raise exception 'La fecha de la devolución no puede ser futura.' using errcode = 'P0001'; end if;
  if p_cuenta is not null and not exists (select 1 from public.cuentas where id = p_cuenta and condominio_id = r.condominio_id) then raise exception 'Cuenta inválida' using errcode = 'P0001'; end if;
  select * into s from public.saldos_favor where id = r.saldo_favor_id for update;
  disp := coalesce(s.monto - s.aplicado, 0);
  if disp <= 0.009 then raise exception 'El saldo a favor de este reembolso ya se aplicó a otras cuotas de la unidad: no queda nada por devolver.' using errcode = 'P0001'; end if;
  insert into public.devoluciones (condominio_id, unidad, reservacion_id, saldo_favor_id, monto, fecha, cuenta_id, referencia, concepto, registrado_por)
    values (r.condominio_id, s.unidad, r.id, s.id, disp, f, p_cuenta, nullif(left(btrim(coalesce(p_referencia, '')), 80), ''),
      'Reembolso de ' || r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || ' · unidad ' || s.unidad, (select auth.uid()));
  update public.saldos_favor set aplicado = monto where id = s.id;
  update public.reservaciones set reembolso_devuelto = disp, reembolso_devuelto_en = now() where id = r.id;
  perform private.notificar_usuario(r.residente_id, r.condominio_id, 'Reembolso devuelto',
    r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || ' · se te devolvieron $' || to_char(disp, 'FM999,999,990.00') || '.', '/residente/comunidad');
  return disp;
end $$;
revoke all on function public.registrar_devolucion_reserva(uuid, date, uuid, text) from public, anon;
grant execute on function public.registrar_devolucion_reserva(uuid, date, uuid, text) to authenticated;

-- 9) Los reportes financieros restan las devoluciones (mismo contenido que tenían, más esa resta).
create or replace function public.reporte_movimientos(p_condominio uuid, p_anio integer)
 returns table(seccion text, grupo text, concepto text, mes integer, monto numeric)
 language plpgsql stable security definer set search_path to ''
as $$
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  return query
  select 'ingreso'::text, 'ingreso'::text,
    case c.tipo when 'ordinaria' then 'Mantenimiento' when 'fondo_reserva' then 'Fondo de reserva' when 'extraordinaria' then 'Extraordinarios' else 'Otros ingresos' end,
    extract(month from a.fecha)::int, sum(a.monto)
  from public.abonos a join public.cuotas c on c.id = a.cuota_id
  where a.condominio_id = p_condominio and not a.sin_ingreso and extract(year from a.fecha) = p_anio
  group by 3, 4
  union all
  select 'ingreso', 'ingreso',
    -- Un pago anticipado (queda como saldo a favor de la casa) es cuota ordinaria cobrada por adelantado
    case when v.tipo = 'otro' and v.concepto ~* '^saldo a favor' then 'Mantenimiento' else case v.tipo when 'pago_no_identificado' then 'Pago no identificado' when 'cheque_devuelto' then 'Cheque devuelto'
      when 'prestamo' then 'Préstamo' when 'pago_proveedor_devuelto' then 'Pago a proveedor devuelto'
      when 'mantenimiento' then 'Mantenimiento' when 'fondo_reserva' then 'Fondo de reserva' when 'extraordinario' then 'Extraordinarios'
      else 'Otros ingresos' end end,
    extract(month from v.fecha)::int, sum(v.monto)
  from public.ingresos_varios v
  where v.condominio_id = p_condominio and extract(year from v.fecha) = p_anio
  group by 3, 4
  union all
  select 'ingreso', 'ingreso', 'Extraordinarios', extract(month from d.fecha)::int, -sum(d.monto)
  from public.devoluciones d
  where d.condominio_id = p_condominio and extract(year from d.fecha) = p_anio
  group by 4
  union all
  select 'gasto', coalesce(k.tipo, 'otro'), coalesce(k.nombre, 'Sin categoría'),
    extract(month from g.fecha)::int, sum(g.monto)
  from public.gastos g left join public.categorias_gasto k on k.id = g.categoria_id
  where g.condominio_id = p_condominio and g.estado = 'aprobado' and extract(year from g.fecha) = p_anio
  group by 2, 3, 4;
end $$;

create or replace function public.reporte_saldos(p_condominio uuid, p_anio integer)
 returns table(cuenta text, mes integer, saldo numeric)
 language plpgsql stable security definer set search_path to ''
as $$
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  return query
  with meses as (
    select m, (make_date(p_anio, m, 1) + interval '1 month' - interval '1 day')::date as fin from generate_series(1, 12) m
  ), ctas as (
    select id, nombre, saldo_inicial, fecha_saldo, creado_en from public.cuentas where condominio_id = p_condominio and activa
  ), mov as (
    select a.cuenta_id, a.fecha, a.monto from public.abonos a where a.condominio_id = p_condominio and not a.sin_ingreso
    union all select v.cuenta_id, v.fecha, v.monto from public.ingresos_varios v where v.condominio_id = p_condominio
    union all select d.cuenta_id, d.fecha, -d.monto from public.devoluciones d where d.condominio_id = p_condominio
    union all select g.cuenta_id, coalesce(g.pagado_en, g.fecha), -g.monto from public.gastos g where g.condominio_id = p_condominio and g.estado = 'aprobado'
    union all select t.cuenta_origen, t.fecha, -t.monto from public.traspasos t where t.condominio_id = p_condominio
    union all select t.cuenta_destino, t.fecha, t.monto from public.traspasos t where t.condominio_id = p_condominio
  )
  select c.nombre, me.m,
    c.saldo_inicial + coalesce((select sum(x.monto) from mov x where x.cuenta_id = c.id and x.fecha >= c.fecha_saldo and x.fecha <= me.fin), 0)
  from ctas c cross join meses me
  union all
  select 'Sin cuenta asignada', me.m, coalesce((select sum(x.monto) from mov x where x.cuenta_id is null and x.fecha <= me.fin), 0)
  from meses me;
end $$;

create or replace function public.resumen_mensual(p_condominio uuid, p_mes date)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare m date := date_trunc('month', p_mes)::date; fin date := (date_trunc('month', p_mes) + interval '1 month')::date;
        hoy date := private.hoy_mx(); r jsonb;
begin
  if (select auth.uid()) is not null and not (select private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  select jsonb_build_object(
    'mes', m,
    'cobrado', coalesce((select sum(monto) from public.abonos where condominio_id = p_condominio and not sin_ingreso and fecha >= m and fecha < fin), 0)
             - coalesce((select sum(monto) from public.devoluciones where condominio_id = p_condominio and fecha >= m and fecha < fin), 0),
    'otros_ingresos', coalesce((select sum(monto) from public.ingresos_varios where condominio_id = p_condominio and fecha >= m and fecha < fin), 0),
    'gastos', coalesce((select sum(monto) from public.gastos where condominio_id = p_condominio and estado = 'aprobado' and fecha >= m and fecha < fin), 0),
    'gastos_pendientes', coalesce((select count(*) from public.gastos where condominio_id = p_condominio and estado = 'pendiente'), 0),
    'vencido', coalesce((select sum(monto + recargo - monto_pagado) from public.cuotas where condominio_id = p_condominio and estado not in ('pagada','cancelada') and private.vence_ef(condominio_id, tipo, vence, monto + recargo - monto_pagado) < hoy and monto + recargo - monto_pagado > 0.009), 0),
    'unidades_morosas', coalesce((select count(distinct unidad) from public.cuotas where condominio_id = p_condominio and estado not in ('pagada','cancelada') and private.vence_ef(condominio_id, tipo, vence, monto + recargo - monto_pagado) < hoy and monto + recargo - monto_pagado > 0.009), 0),
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('nombre', x.nombre, 'monto', x.monto) order by x.monto desc) from (
        select coalesce(c.nombre, 'Sin categoría') nombre, sum(g.monto) monto from public.gastos g left join public.categorias_gasto c on c.id = g.categoria_id
        where g.condominio_id = p_condominio and g.estado = 'aprobado' and g.fecha >= m and g.fecha < fin group by 1 order by 2 desc limit 6) x), '[]'::jsonb),
    'deudores', coalesce((select jsonb_agg(jsonb_build_object('unidad', d.unidad, 'propietario', d.propietario, 'saldo', d.saldo) order by d.saldo desc) from (
        select q.unidad, u.propietario, sum(q.monto + q.recargo - q.monto_pagado) saldo from public.cuotas q
        left join public.unidades u on u.condominio_id = q.condominio_id and u.numero = q.unidad
        where q.condominio_id = p_condominio and q.estado not in ('pagada','cancelada') and private.vence_ef(q.condominio_id, q.tipo, q.vence, q.monto + q.recargo - q.monto_pagado) < hoy and q.monto + q.recargo - q.monto_pagado > 0.009
        group by q.unidad, u.propietario order by 3 desc limit 10) d), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create or replace function public.resumen_condominios()
 returns table(inscripcion_id uuid, condominio_id uuid, nombre text, unidades bigint, vencido numeric, facturado_vencido numeric, cobrado_mes numeric, incidencias_abiertas bigint, avisos_pendientes bigint, gastos_pendientes bigint)
 language plpgsql stable security definer set search_path to ''
as $$
declare hoy date := private.hoy_mx(); inicio date := date_trunc('month', private.hoy_mx())::date;
begin
  return query
  select i.id, c.id, c.nombre,
    (select count(*) from public.unidades u where u.condominio_id = c.id and u.activa),
    coalesce((select sum(q.monto + q.recargo - q.monto_pagado) from public.cuotas q where q.condominio_id = c.id and q.estado not in ('pagada','cancelada') and private.vence_ef(q.condominio_id, q.tipo, q.vence, q.monto + q.recargo - q.monto_pagado) < hoy and q.monto + q.recargo - q.monto_pagado > 0.009), 0),
    coalesce((select sum(q.monto + q.recargo) from public.cuotas q where q.condominio_id = c.id and q.estado <> 'cancelada' and private.vence_ef(q.condominio_id, q.tipo, q.vence, q.monto + q.recargo - q.monto_pagado) < hoy and not q.importada), 0),
    coalesce((select sum(a.monto) from public.abonos a where a.condominio_id = c.id and not a.sin_ingreso and a.fecha >= inicio), 0)
      - coalesce((select sum(d.monto) from public.devoluciones d where d.condominio_id = c.id and d.fecha >= inicio), 0),
    (select count(*) from public.incidencias x where x.condominio_id = c.id and x.estado not in ('resuelta','cerrada')),
    (select count(*) from public.avisos_pago v where v.condominio_id = c.id and v.estado = 'pendiente'),
    (select count(*) from public.gastos g where g.condominio_id = c.id and g.estado = 'pendiente')
  from public.inscripciones i join public.condominios c on c.id = i.condominio_id
  where i.user_id = (select auth.uid()) and i.rol = 'administrador' and i.estado = 'activo' and c.estatus = 'activo'
  order by c.nombre;
end $$;
