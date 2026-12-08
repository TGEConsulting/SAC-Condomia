-- Estados de cuenta por fondo: ordinario (gastos fijos), reserva (gastos variables) y extraordinario (proyectos).
-- Aditivo: no cambia los reportes que ya existen.

-- 1) Proyectos del fondo extraordinario.
create table if not exists public.proyectos (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 2 and 80),
  presupuesto numeric check (presupuesto is null or presupuesto >= 0),
  cerrado boolean not null default false,
  creado_por uuid,
  creado_en timestamptz not null default now()
);
create unique index if not exists proyectos_nombre_unico on public.proyectos (condominio_id, lower(btrim(nombre)));
alter table public.proyectos enable row level security;
drop policy if exists proyectos_sel on public.proyectos;
create policy proyectos_sel on public.proyectos for select
  using ((select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin()));
drop policy if exists proyectos_adm on public.proyectos;
create policy proyectos_adm on public.proyectos for all
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])))
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));

-- 2) Configuración por condominio: saldo inicial de cada fondo y a qué fondo van los recargos.
create table if not exists public.fondos_config (
  condominio_id uuid primary key references public.condominios(id) on delete cascade,
  fondo_recargos text not null default 'reserva' check (fondo_recargos in ('ordinario', 'reserva', 'extraordinario')),
  saldo_ordinario numeric not null default 0,
  saldo_reserva numeric not null default 0,
  saldo_extraordinario numeric not null default 0,
  fecha_saldo date,
  -- Antes de esta fecha todo se pagó con la cuota ordinaria (lo cobrado como fondo de reserva sí se guarda en la reserva): los fondos se separan desde aquí.
  inicio_separacion date not null default date '2027-01-01',
  actualizado_en timestamptz not null default now()
);
alter table public.fondos_config add column if not exists inicio_separacion date not null default date '2027-01-01';
-- Los recargos por mora van al fondo de reserva (junto con tags y multas), salvo que se elija otro fondo
alter table public.fondos_config alter column fondo_recargos set default 'reserva';
update public.fondos_config set fondo_recargos = 'reserva' where fondo_recargos = 'ordinario';
alter table public.fondos_config enable row level security;
drop policy if exists fondos_config_sel on public.fondos_config;
create policy fondos_config_sel on public.fondos_config for select
  using ((select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin()));
drop policy if exists fondos_config_adm on public.fondos_config;
create policy fondos_config_adm on public.fondos_config for all
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])))
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));

-- 3) Traspasos entre fondos (cuando un fondo le presta o le devuelve a otro). No mueven dinero entre cuentas de banco.
create table if not exists public.fondos_traspasos (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  fecha date not null,
  origen text not null check (origen in ('ordinario', 'reserva', 'extraordinario')),
  destino text not null check (destino in ('ordinario', 'reserva', 'extraordinario')),
  monto numeric not null check (monto > 0),
  concepto text,
  registrado_por uuid,
  creado_en timestamptz not null default now(),
  check (origen <> destino)
);
create index if not exists fondos_traspasos_condominio_idx on public.fondos_traspasos (condominio_id, fecha);
alter table public.fondos_traspasos enable row level security;
drop policy if exists fondos_traspasos_sel on public.fondos_traspasos;
create policy fondos_traspasos_sel on public.fondos_traspasos for select
  using ((select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin()));
drop policy if exists fondos_traspasos_adm on public.fondos_traspasos;
create policy fondos_traspasos_adm on public.fondos_traspasos for all
  using ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])))
  with check ((select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[])));

-- 4) Fondo y proyecto en cuotas, gastos, otros ingresos y devoluciones. Vacío = se deduce del tipo.
alter table public.cuotas
  add column if not exists fondo text check (fondo is null or fondo in ('ordinario', 'reserva', 'extraordinario')),
  add column if not exists proyecto_id uuid references public.proyectos(id) on delete set null;
alter table public.gastos
  add column if not exists fondo text check (fondo is null or fondo in ('ordinario', 'reserva', 'extraordinario')),
  add column if not exists proyecto_id uuid references public.proyectos(id) on delete set null;
alter table public.ingresos_varios
  add column if not exists fondo text check (fondo is null or fondo in ('ordinario', 'reserva', 'extraordinario')),
  add column if not exists proyecto_id uuid references public.proyectos(id) on delete set null;
alter table public.devoluciones
  add column if not exists fondo text not null default 'ordinario' check (fondo in ('ordinario', 'reserva', 'extraordinario'));
create index if not exists cuotas_proyecto_idx on public.cuotas (proyecto_id) where proyecto_id is not null;
create index if not exists gastos_proyecto_idx on public.gastos (proyecto_id) where proyecto_id is not null;

-- 5) Las cuotas de reservación de áreas comunes cuentan en el fondo ordinario (las ya creadas y las nuevas).
update public.cuotas c set fondo = 'ordinario'
  where c.fondo is null and exists (select 1 from public.reservaciones r where r.cuota_id = c.id);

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
    insert into public.cuotas (condominio_id, unidad, concepto, monto, vence, periodo, tipo, fondo)
      values (new.condominio_id, new.unidad, 'Reservación de ' || new.area || ' · ' || to_char(new.fecha, 'DD/MM/YYYY'), a.cuota, v, date_trunc('month', v)::date, 'extraordinaria', 'ordinario')
      returning id into q;
    update public.reservaciones set cuota_id = q, reembolso = least(a.reembolso, a.cuota) where id = new.id;
  elsif tg_op = 'UPDATE' and old.estado is distinct from new.estado and new.estado in ('rechazada', 'cancelada') and new.cuota_id is not null then
    update public.cuotas set estado = 'cancelada', cancelada_en = now(), cancelada_por = (select auth.uid()),
        cancelada_motivo = 'Apartado de área común ' || case new.estado when 'rechazada' then 'rechazado' else 'cancelado' end
      where id = new.cuota_id and monto_pagado = 0 and estado <> 'cancelada';
  end if;
  return null;
end $$;

-- 6) Movimientos por fondo de un año, más el acumulado anterior («previo», mes 0).
--    El recargo de cada pago se separa de la cuota (se cobra al final) y va al fondo configurado.
create or replace function public.estado_fondos(p_condominio uuid, p_anio integer)
 returns table(fondo text, proyecto_id uuid, seccion text, concepto text, mes integer, monto numeric)
 language plpgsql stable security definer set search_path to ''
as $$
#variable_conflict use_column
declare ini date := make_date(p_anio, 1, 1); fin date := make_date(p_anio + 1, 1, 1); desde date; rec text; v_inicio date;
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  select coalesce(f.fecha_saldo, date '1900-01-01'), f.fondo_recargos, f.inicio_separacion into desde, rec, v_inicio from public.fondos_config f where f.condominio_id = p_condominio;
  desde := coalesce(desde, date '1900-01-01'); rec := coalesce(rec, 'reserva'); v_inicio := coalesce(v_inicio, date '2027-01-01');
  return query
  with ab as (
    select a.fecha, a.monto, a.sin_ingreso, c.monto as cuota_monto, c.recargo as cuota_recargo, c.tipo, c.proyecto_id,
      -- Los tags y las multas se cobran para el fondo de reserva
      case when c.incidencia_id is not null or c.concepto ~* '^multa' then 'Multas' when c.concepto ~* '^tag' then 'Tags' end as especial,
      -- Lo anterior al inicio de la separación cuenta en el fondo ordinario, salvo lo asignado a mano a un fondo o proyecto
      -- y lo cobrado como fondo de reserva, que siempre entra a la reserva (no se ha gastado nada de él)
      coalesce(c.fondo, case when c.proyecto_id is not null then 'extraordinario' when c.tipo = 'fondo_reserva' or c.incidencia_id is not null or c.concepto ~* '^(multa|tag)' then 'reserva' when a.fecha < v_inicio then 'ordinario' when c.tipo = 'extraordinaria' then 'extraordinario' else 'ordinario' end) as fondo,
      exists (select 1 from public.reservaciones r where r.cuota_id = c.id) as es_reserva,
      sum(a.monto) over (partition by a.cuota_id order by a.creado_en, a.id) as acum
    from public.abonos a join public.cuotas c on c.id = a.cuota_id
    where a.condominio_id = p_condominio
  ), ab2 as (
    -- Solo es recargo lo que cae entre el monto de la cuota y su recargo; el excedente (saldo a favor) se queda en el fondo de la cuota
    select ab.*, least(greatest(0, ab.acum - ab.cuota_monto), ab.cuota_recargo) - least(greatest(0, ab.acum - ab.monto - ab.cuota_monto), ab.cuota_recargo) as parte_recargo from ab
  ), mov as (
    select ab2.fondo, ab2.proyecto_id, 'ingreso'::text as seccion,
      case when ab2.es_reserva then 'Reservación de áreas comunes' when ab2.especial is not null then ab2.especial when ab2.tipo = 'ordinaria' then 'Cuotas ordinarias' when ab2.tipo = 'fondo_reserva' then 'Fondo de reserva'
           when ab2.tipo = 'extraordinaria' then 'Cuotas extraordinarias' else 'Otros cargos' end as concepto,
      ab2.fecha, ab2.monto - ab2.parte_recargo as monto
    from ab2 where not ab2.sin_ingreso and ab2.monto - ab2.parte_recargo > 0
    union all
    select rec, null::uuid, 'ingreso', 'Recargos', ab2.fecha, ab2.parte_recargo from ab2 where not ab2.sin_ingreso and ab2.parte_recargo > 0
    union all
    select coalesce(v.fondo, case when v.proyecto_id is not null then 'extraordinario' when v.tipo = 'fondo_reserva' then 'reserva' when v.fecha < v_inicio then 'ordinario' when v.tipo = 'extraordinario' then 'extraordinario' else 'ordinario' end),
      v.proyecto_id, 'ingreso',
      -- Un pago anticipado (queda como saldo a favor de la casa) es cuota ordinaria cobrada por adelantado
      case when v.tipo = 'otro' and v.concepto ~* '^saldo a favor' then 'Cuotas ordinarias' else case v.tipo when 'pago_no_identificado' then 'Pago no identificado' when 'cheque_devuelto' then 'Cheque devuelto' when 'prestamo' then 'Préstamo'
        when 'pago_proveedor_devuelto' then 'Pago a proveedor devuelto' when 'mantenimiento' then 'Cuotas ordinarias' when 'fondo_reserva' then 'Fondo de reserva'
        when 'extraordinario' then 'Cuotas extraordinarias' else 'Otros ingresos' end end,
      v.fecha, v.monto
    from public.ingresos_varios v where v.condominio_id = p_condominio
    union all
    select d.fondo, null::uuid, 'ingreso', 'Reembolsos de áreas comunes', d.fecha, -d.monto from public.devoluciones d where d.condominio_id = p_condominio
    union all
    select coalesce(g.fondo, case when g.proyecto_id is not null then 'extraordinario' when g.fecha < v_inicio then 'ordinario' when k.tipo = 'variable' then 'reserva' else 'ordinario' end),
      g.proyecto_id, 'gasto', coalesce(k.nombre, 'Sin categoría'), g.fecha, g.monto
    from public.gastos g left join public.categorias_gasto k on k.id = g.categoria_id
    where g.condominio_id = p_condominio and g.estado = 'aprobado'
    union all
    select t.origen, null::uuid, 'traspaso', 'Traspasos entre fondos', t.fecha, -t.monto from public.fondos_traspasos t where t.condominio_id = p_condominio
    union all
    select t.destino, null::uuid, 'traspaso', 'Traspasos entre fondos', t.fecha, t.monto from public.fondos_traspasos t where t.condominio_id = p_condominio
  )
  select m.fondo, null::uuid, 'previo'::text, 'Saldo anterior'::text, 0, sum(case when m.seccion = 'gasto' then -m.monto else m.monto end)
  from mov m where m.fecha >= desde and m.fecha < ini group by m.fondo
  union all
  select m.fondo, m.proyecto_id, m.seccion, m.concepto, extract(month from m.fecha)::int, sum(m.monto)
  from mov m where m.fecha >= desde and m.fecha >= ini and m.fecha < fin group by m.fondo, m.proyecto_id, m.seccion, m.concepto, extract(month from m.fecha)::int;
end $$;
revoke all on function public.estado_fondos(uuid, integer) from public, anon;
grant execute on function public.estado_fondos(uuid, integer) to authenticated;

-- 7) Resumen histórico de cada proyecto: facturado, recaudado, otros ingresos y gastado.
create or replace function public.proyectos_resumen(p_condominio uuid)
 returns table(proyecto_id uuid, facturado numeric, recaudado numeric, otros_ingresos numeric, gastado numeric)
 language plpgsql stable security definer set search_path to ''
as $$
#variable_conflict use_column
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  return query
  select p.id,
    coalesce((select sum(c.monto) from public.cuotas c where c.proyecto_id = p.id and c.estado <> 'cancelada'), 0),
    coalesce((select sum(least(c.monto_pagado, c.monto)) from public.cuotas c where c.proyecto_id = p.id and c.estado <> 'cancelada'), 0),
    coalesce((select sum(v.monto) from public.ingresos_varios v where v.proyecto_id = p.id), 0),
    coalesce((select sum(g.monto) from public.gastos g where g.proyecto_id = p.id and g.estado = 'aprobado'), 0)
  from public.proyectos p where p.condominio_id = p_condominio;
end $$;
revoke all on function public.proyectos_resumen(uuid) from public, anon;
grant execute on function public.proyectos_resumen(uuid) to authenticated;
