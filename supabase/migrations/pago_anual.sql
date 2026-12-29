-- Pago del año completo con descuento (Asamblea del 22/11/2026, acuerdo A-07: 10 % si se paga en enero y 5 % en febrero).
-- La administración confirma qué casa pagó el año. Su saldo a favor se aparta, cada cuota del año nace con el descuento
-- incluido y se cubre sola. La cuota mensual de la casa (unidades.cuota_mensual) no cambia, así que el año siguiente vuelve sola.
-- Aditivo: con los porcentajes en 0 (el valor inicial) y sin pagos anuales registrados, nada cambia.
-- Cambia un fragmento de cuatro funciones de producción; si alguna no está tal cual, no se aplica nada.
-- Aplicar antes de publicar el código. Se puede volver a aplicar.
-- Para deshacer: cancelar antes los pagos anuales activos (cancelar_pago_anual regresa lo no usado a saldo a favor).
set local lock_timeout = '5s';

-- 1. Regla por condominio -----------------------------------------------------------------------------------------------
alter table public.cobranza_reglas
  add column if not exists anual_desc_enero numeric not null default 0 check (anual_desc_enero between 0 and 50),
  add column if not exists anual_desc_febrero numeric not null default 0 check (anual_desc_febrero between 0 and 50);
comment on column public.cobranza_reglas.anual_desc_enero is 'Descuento (%) al pagar el año completo de cuota ordinaria a más tardar el 31 de enero. 0: sin descuento.';
comment on column public.cobranza_reglas.anual_desc_febrero is 'Descuento (%) al pagar el año completo en febrero, con enero pagado. 0: sin descuento.';

drop trigger if exists aud_reglas_anual on public.cobranza_reglas;
create trigger aud_reglas_anual after update of anual_desc_enero, anual_desc_febrero on public.cobranza_reglas
  for each row execute function private.auditar('reglas', 'anual_desc_enero,anual_desc_febrero');

-- 2. Pagos anuales ------------------------------------------------------------------------------------------------------
create table if not exists public.pagos_anuales (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  anio int not null check (anio between 2020 and 2100),
  mes_descuento int not null check (mes_descuento in (1, 2)),
  descuento numeric not null check (descuento > 0 and descuento <= 50),
  cuota_normal numeric not null check (cuota_normal > 0),
  total numeric not null check (total > 0),
  -- Lo que se cobra cada mes todavía sin pagar; los centavos que sobran van en `mes_ajuste`
  mensual numeric not null check (mensual > 0),
  mes_ajuste int not null check (mes_ajuste between 1 and 12),
  ajuste numeric not null check (ajuste > 0),
  -- Dinero apartado que falta usar: el que ya contó como ingreso y el que cuenta al aplicarse (igual que saldos_favor.ingreso_registrado)
  por_aplicar numeric not null default 0 check (por_aplicar >= 0),
  por_aplicar_sin_ingreso numeric not null default 0 check (por_aplicar_sin_ingreso >= 0),
  fecha_pago date not null,
  estado text not null default 'activo' check (estado in ('activo', 'cancelado')),
  registrado_por uuid references auth.users(id) on delete set null,
  creado_en timestamptz not null default now(),
  cancelado_por uuid references auth.users(id) on delete set null,
  cancelado_en timestamptz,
  motivo text
);
create unique index if not exists pagos_anuales_uno on public.pagos_anuales (condominio_id, unidad, anio) where estado = 'activo';
alter table public.pagos_anuales enable row level security;
revoke all on public.pagos_anuales from anon, authenticated;
grant select on public.pagos_anuales to authenticated;
grant all on public.pagos_anuales to service_role;
drop policy if exists pagos_anuales_sel on public.pagos_anuales;
create policy pagos_anuales_sel on public.pagos_anuales for select to authenticated using (
  (select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[]))
  or (select private.es_propietario_de_unidad(condominio_id, unidad)) or (select private.es_superadmin()));

-- 3. Funciones internas -------------------------------------------------------------------------------------------------
-- Lo que se cobra a la casa en un mes de un año ya pagado; nulo si no tiene pago anual
create or replace function private.anual_monto(cid uuid, u text, p_periodo date)
 returns numeric language sql stable security definer set search_path to ''
as $function$
  select case when a.mes_ajuste = extract(month from p_periodo) then a.ajuste else a.mensual end
  from public.pagos_anuales a
  where a.condominio_id = cid and a.unidad = u and a.anio = extract(year from p_periodo) and a.estado = 'activo'
$function$;

-- Fecha del depósito que dejó un saldo a favor
create or replace function private.saldo_favor_fecha(s public.saldos_favor)
 returns date language sql stable security definer set search_path to ''
as $function$
  select coalesce((select a.fecha from public.avisos_pago a where a.id = s.aviso_id), (s.creado_en at time zone 'America/Mexico_City')::date)
$function$;

-- Cuentas del pago anual de una casa con el descuento de enero (1) o de febrero (2). `motivo` nulo: procede.
-- `clave` dice qué falta: 'enero' (pagar enero antes), 'saldo' (completar el dinero) u 'otro' (no procede)
create or replace function private.anual_calculo(cid uuid, u text, p_anio int, p_mes int)
 returns table(cuota numeric, descuento numeric, total numeric, pagado numeric, mensual numeric, mes_ajuste int, ajuste numeric,
               necesario numeric, disponible numeric, fecha_pago date, motivo text, clave text)
 language plpgsql stable security definer set search_path to ''
as $function$
declare
  corte date := (make_date(p_anio, p_mes, 1) + interval '1 month')::date - 1;
  cerradas int; suma_cerradas numeric; suma_abiertas numeric; mayor_abierta numeric; restan int; meses int[]; tarde boolean; conv boolean;
begin
  clave := 'otro';
  select un.cuota_mensual into cuota from public.unidades un where un.condominio_id = cid and un.numero = u and un.activa;
  select case p_mes when 1 then r.anual_desc_enero else r.anual_desc_febrero end into descuento from public.cobranza_reglas r where r.condominio_id = cid;
  descuento := coalesce(descuento, 0);
  if coalesce(cuota, 0) <= 0 then motivo := 'La casa no está activa o no tiene cuota mensual.'; return next; return; end if;
  if descuento <= 0 then motivo := 'No hay descuento por pago anual para ese mes.'; return next; return; end if;
  if exists (select 1 from public.pagos_anuales a where a.condominio_id = cid and a.unidad = u and a.anio = p_anio and a.estado = 'activo') then
    motivo := 'La casa ya tiene registrado el pago de ese año.'; return next; return;
  end if;
  total := round(cuota * 12 * (100 - descuento) / 100, 2);

  -- Lo ya cubierto del año. Un recibo que usó dinero ya depositado lleva la fecha en que se aplicó, no la del depósito
  select count(*) filter (where c.estado = 'pagada'), coalesce(sum(c.monto) filter (where c.estado = 'pagada'), 0),
         coalesce(sum(c.monto_pagado) filter (where c.estado <> 'pagada'), 0), coalesce(max(c.monto_pagado) filter (where c.estado <> 'pagada'), 0),
         coalesce(bool_or(private.en_convenio_abierto(c.id)), false),
         coalesce(bool_or(c.estado = 'pagada' and exists (select 1 from public.abonos b where b.cuota_id = c.id and b.fecha > corte
           and coalesce(b.nota, '') !~ '^(Pago anual|Saldo a favor)')), false)
    into cerradas, suma_cerradas, suma_abiertas, mayor_abierta, conv, tarde
    from public.cuotas c where c.condominio_id = cid and c.unidad = u and c.tipo = 'ordinaria' and c.estado <> 'cancelada'
      and c.periodo >= make_date(p_anio, 1, 1) and c.periodo <= make_date(p_anio, 12, 31);
  pagado := suma_cerradas + suma_abiertas;
  select array_agg(m order by m) into meses from generate_series(1, 12) m
    where not exists (select 1 from public.cuotas c where c.condominio_id = cid and c.unidad = u and c.tipo = 'ordinaria' and c.estado = 'pagada' and c.periodo = make_date(p_anio, m, 1));
  restan := coalesce(cardinality(meses), 0);

  select coalesce(sum(s.monto - s.aplicado), 0), max(private.saldo_favor_fecha(s)) into disponible, fecha_pago
    from public.saldos_favor s where s.condominio_id = cid and s.unidad = u and s.monto - s.aplicado > 0.009 and private.saldo_favor_fecha(s) <= corte;

  if restan = 0 or total - suma_cerradas <= 0 then motivo := 'La casa ya pagó todas las cuotas de ese año.'; return next; return; end if;
  mensual := trunc((total - suma_cerradas) / restan, 2);
  mes_ajuste := meses[restan];
  ajuste := total - suma_cerradas - mensual * (restan - 1);
  necesario := total - pagado;

  clave := case
    when conv or tarde then 'otro'
    when p_mes = 2 and 1 = any(meses) then 'enero'
    when mayor_abierta > least(mensual, ajuste) + 0.009 then 'otro'
    when disponible + 0.009 < necesario then 'saldo'
  end;
  motivo := case
    when conv then 'Una cuota de ese año está en un convenio de pago.'
    when tarde then 'Hay cuotas de ese año pagadas después del plazo del descuento.'
    when p_mes = 2 and 1 = any(meses) then 'Para el descuento de febrero, primero debe estar pagada la cuota de enero.'
    when mayor_abierta > least(mensual, ajuste) + 0.009 then 'Una cuota abierta ya tiene abonado más que la cuota con descuento. Termina de cobrarla primero.'
    when disponible + 0.009 < necesario then 'El saldo a favor no alcanza: faltan $' || to_char(necesario - disponible, 'FM999,999,990.00') || '.'
  end;
  return next;
end $function$;

-- Lo que le falta a una casa para pagar el año. Con el descuento de febrero, enero se paga antes, completo y con su recargo.
-- Sin fila si no procede. `falta` ya descuenta su saldo a favor
create or replace function private.anual_falta(cid uuid, u text, p_anio int, p_mes int)
 returns table(cuota numeric, descuento numeric, total numeric, pagado numeric, enero_id uuid, enero_falta numeric, resto numeric,
               disponible numeric, falta numeric, limite date, clave text)
 language plpgsql stable security definer set search_path to ''
as $function$
declare k record; e record;
begin
  select * into k from private.anual_calculo(cid, u, p_anio, p_mes);
  if k.clave = 'otro' then return; end if;
  cuota := k.cuota; descuento := k.descuento; total := k.total; pagado := k.pagado; disponible := k.disponible; clave := k.clave;
  limite := (make_date(p_anio, p_mes, 1) + interval '1 month')::date - 1;
  enero_falta := 0; resto := k.necesario;
  if k.clave = 'enero' then
    select c.id, c.monto, c.monto_pagado, c.monto + c.recargo - c.monto_pagado as saldo into e from public.cuotas c
      where c.condominio_id = cid and c.unidad = u and c.tipo = 'ordinaria' and c.estado not in ('pagada', 'cancelada') and c.periodo = make_date(p_anio, 1, 1) limit 1;
    enero_id := e.id; enero_falta := coalesce(e.saldo, k.cuota);
    resto := k.total - coalesce(e.monto, k.cuota) - (k.pagado - coalesce(e.monto_pagado, 0));
  end if;
  falta := greatest(enero_falta + resto - disponible, 0);
  return next;
end $function$;

-- Cubre con el dinero apartado las cuotas ya generadas de ese pago anual
create or replace function private.anual_cubrir(p_id uuid)
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare a public.pagos_anuales; c record; falta numeric; toma numeric; f text; n int := 0;
begin
  select * into a from public.pagos_anuales where id = p_id and estado = 'activo' for update;
  if not found then return 0; end if;
  for c in select q.id, q.monto + q.recargo - q.monto_pagado as saldo from public.cuotas q
      where q.condominio_id = a.condominio_id and q.unidad = a.unidad and q.tipo = 'ordinaria' and q.estado not in ('pagada', 'cancelada')
        and q.periodo >= make_date(a.anio, 1, 1) and q.periodo <= make_date(a.anio, 12, 31) and q.monto + q.recargo - q.monto_pagado > 0.009
      order by q.periodo for update loop
    falta := c.saldo;
    toma := least(falta, a.por_aplicar);
    if toma > 0.009 then
      f := private.aplicar_abono(c.id, toma, 'otro', null, private.hoy_mx(), null, 'Pago anual ' || a.anio, (select auth.uid()));
      -- El depósito ya se contó como ingreso: el recibo no lo cuenta otra vez
      update public.abonos set sin_ingreso = true where condominio_id = a.condominio_id and folio = f;
      a.por_aplicar := a.por_aplicar - toma; falta := falta - toma;
    end if;
    toma := least(falta, a.por_aplicar_sin_ingreso);
    if toma > 0.009 then
      perform private.aplicar_abono(c.id, toma, 'otro', null, private.hoy_mx(), null, 'Pago anual ' || a.anio, (select auth.uid()));
      a.por_aplicar_sin_ingreso := a.por_aplicar_sin_ingreso - toma; falta := falta - toma;
    end if;
    if falta <= 0.009 then n := n + 1; end if;
  end loop;
  update public.pagos_anuales set por_aplicar = a.por_aplicar, por_aplicar_sin_ingreso = a.por_aplicar_sin_ingreso where id = a.id;
  return n;
end $function$;

-- Todas las casas con el año pagado. Un problema con una no detiene a las demás ni la generación de cuotas
create or replace function private.anual_cubrir_condominio(cid uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare a record;
begin
  for a in select p.id, p.unidad from public.pagos_anuales p where p.condominio_id = cid and p.estado = 'activo'
      and exists (select 1 from public.cuotas q where q.condominio_id = cid and q.unidad = p.unidad and q.tipo = 'ordinaria' and q.estado not in ('pagada', 'cancelada')
        and q.periodo >= make_date(p.anio, 1, 1) and q.periodo <= make_date(p.anio, 12, 31)) loop
    begin
      perform private.anual_cubrir(a.id);
    exception when others then
      insert into public.automatizacion_log (condominio_id, fecha, accion, detalle) values (cid, private.hoy_mx(), 'error', 'pago_anual casa ' || a.unidad || ': ' || sqlerrm);
    end;
  end loop;
end $function$;

-- 4. Funciones que usa la pantalla (solo la administración) ----------------------------------------------------------------
-- Casas cuyo saldo a favor ya cubre el año, con el mejor descuento que les toca
create or replace function public.pago_anual_candidatas(p_condominio uuid, p_anio int)
 returns table(unidad text, propietario text, mes int, cuota numeric, descuento numeric, total numeric, pagado numeric, mensual numeric, ajuste numeric,
               necesario numeric, disponible numeric, fecha_pago date)
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  return query
  select distinct on (un.numero) un.numero, un.propietario, m, k.cuota, k.descuento, k.total, k.pagado, k.mensual, k.ajuste, k.necesario, k.disponible, k.fecha_pago
  from public.unidades un cross join generate_series(1, 2) m cross join lateral private.anual_calculo(p_condominio, un.numero, p_anio, m) k
  where un.condominio_id = p_condominio and un.activa and k.motivo is null
    and exists (select 1 from public.saldos_favor s where s.condominio_id = p_condominio and s.unidad = un.numero and s.monto - s.aplicado > 0.009)
  order by un.numero, k.descuento desc, m;
end $function$;

-- Casas que van a pagar el año (su saldo a favor ya cubre la mitad) y todavía no se pueden registrar
create or replace function public.pago_anual_pendientes(p_condominio uuid, p_anio int)
 returns table(unidad text, propietario text, mes int, descuento numeric, total numeric, enero_id uuid, enero_falta numeric, resto numeric,
               disponible numeric, falta numeric, limite date)
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  return query
  select distinct on (x.numero) x.numero, x.propietario, x.m, x.descuento, x.total, x.enero_id, x.enero_falta, x.resto, x.disponible, x.falta, x.limite
  from (
    select un.numero, un.propietario, m, f.*, bool_or(f.clave is null) over (partition by un.numero) as lista
    from public.unidades un cross join generate_series(1, 2) m cross join lateral private.anual_falta(p_condominio, un.numero, p_anio, m) f
    where un.condominio_id = p_condominio and un.activa
      and exists (select 1 from public.saldos_favor s where s.condominio_id = p_condominio and s.unidad = un.numero and s.monto - s.aplicado > 0.009)
  ) x
  where not x.lista and x.disponible * 2 >= x.enero_falta + x.resto and (x.limite >= private.hoy_mx() or x.falta = 0)
  order by x.numero, x.descuento desc, x.m;
end $function$;

-- Lo que ve el propietario: cuánto pagaría por el año en enero y en febrero. Solo de diciembre a febrero, con la regla encendida
create or replace function public.pago_anual_opciones(p_condominio uuid, p_unidad text)
 returns table(anio int, mes int, cuota numeric, descuento numeric, total numeric, pagado numeric, enero_falta numeric, resto numeric,
               disponible numeric, falta numeric, limite date)
 language plpgsql stable security definer set search_path to ''
as $function$
declare hoy date := private.hoy_mx(); a int;
begin
  if not (select private.es_propietario_de_unidad(p_condominio, p_unidad)) then raise exception 'Sin permiso'; end if;
  a := case extract(month from hoy) when 12 then extract(year from hoy) + 1 when 1 then extract(year from hoy) when 2 then extract(year from hoy) end;
  if a is null then return; end if;
  return query
  select a, m, f.cuota, f.descuento, f.total, f.pagado, f.enero_falta, f.resto, f.disponible, f.falta, f.limite
  from generate_series(1, 2) m cross join lateral private.anual_falta(p_condominio, p_unidad, a, m) f
  where f.limite >= hoy or f.falta = 0
  order by m;
end $function$;

create or replace function public.registrar_pago_anual(p_condominio uuid, p_unidad text, p_anio int, p_mes int)
 returns uuid language plpgsql security definer set search_path to ''
as $function$
declare k record; s record; falta numeric; toma numeric; con numeric := 0; sin numeric := 0; v_id uuid;
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p_mes not in (1, 2) then raise exception 'Mes de descuento inválido'; end if;
  perform 1 from public.unidades where condominio_id = p_condominio and numero = p_unidad for update;
  if not found then raise exception 'La unidad no existe.'; end if;
  perform 1 from public.saldos_favor where condominio_id = p_condominio and unidad = p_unidad for update;
  perform 1 from public.cuotas where condominio_id = p_condominio and unidad = p_unidad and tipo = 'ordinaria' and periodo >= make_date(p_anio, 1, 1) and periodo <= make_date(p_anio, 12, 31) for update;
  select * into k from private.anual_calculo(p_condominio, p_unidad, p_anio, p_mes);
  if k.motivo is not null then raise exception '%', k.motivo; end if;

  -- Se aparta el dinero, del depósito más antiguo al más nuevo, sin tocar los posteriores al plazo
  falta := k.necesario;
  for s in select f.id, f.monto - f.aplicado as queda, f.ingreso_registrado from public.saldos_favor f
      where f.condominio_id = p_condominio and f.unidad = p_unidad and f.monto - f.aplicado > 0.009
        and private.saldo_favor_fecha(f) < (make_date(p_anio, p_mes, 1) + interval '1 month')::date
      order by private.saldo_favor_fecha(f), f.creado_en, f.id loop
    exit when falta <= 0;
    toma := least(s.queda, falta);
    update public.saldos_favor set aplicado = aplicado + toma where id = s.id;
    if s.ingreso_registrado then con := con + toma; else sin := sin + toma; end if;
    falta := falta - toma;
  end loop;

  insert into public.pagos_anuales (condominio_id, unidad, anio, mes_descuento, descuento, cuota_normal, total, mensual, mes_ajuste, ajuste, por_aplicar, por_aplicar_sin_ingreso, fecha_pago, registrado_por)
    values (p_condominio, p_unidad, p_anio, p_mes, k.descuento, k.cuota, k.total, k.mensual, k.mes_ajuste, k.ajuste, con, sin, k.fecha_pago, (select auth.uid()))
    returning id into v_id;

  -- Las cuotas del año que ya se habían generado sin descuento. Pagó a tiempo, así que tampoco lleva recargo
  update public.cuotas c set monto = private.anual_monto(p_condominio, p_unidad, c.periodo), recargo = 0, recargo_condonado = c.recargo_condonado or c.recargo > 0
    where c.condominio_id = p_condominio and c.unidad = p_unidad and c.tipo = 'ordinaria' and c.estado not in ('pagada', 'cancelada')
      and c.periodo >= make_date(p_anio, 1, 1) and c.periodo <= make_date(p_anio, 12, 31);
  perform private.anual_cubrir(v_id);
  return v_id;
end $function$;

create or replace function public.cancelar_pago_anual(p_id uuid, p_motivo text)
 returns numeric language plpgsql security definer set search_path to ''
as $function$
declare a public.pagos_anuales; m text := nullif(trim(p_motivo), '');
begin
  select * into a from public.pagos_anuales where id = p_id for update;
  if not found then raise exception 'Pago anual no encontrado'; end if;
  if not (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if a.estado <> 'activo' then raise exception 'Este pago anual ya estaba cancelado.'; end if;
  if m is null then raise exception 'Escribe el motivo.'; end if;
  -- Lo que no se ha usado regresa a saldo a favor, con la fecha del depósito, para poder registrarlo de nuevo
  insert into public.saldos_favor (condominio_id, unidad, monto, nota, ingreso_registrado, creado_en)
    select a.condominio_id, a.unidad, x.monto, 'Regresa del pago anual ' || a.anio || ' cancelado', x.registrado, (a.fecha_pago::timestamp + interval '12 hours') at time zone 'America/Mexico_City'
    from (values (a.por_aplicar, true), (a.por_aplicar_sin_ingreso, false)) x(monto, registrado) where x.monto > 0;
  update public.pagos_anuales set estado = 'cancelado', por_aplicar = 0, por_aplicar_sin_ingreso = 0, cancelado_por = (select auth.uid()), cancelado_en = now(), motivo = left(m, 300) where id = a.id;
  return a.por_aplicar + a.por_aplicar_sin_ingreso;
end $function$;

drop trigger if exists aud_pagos_anuales on public.pagos_anuales;
create trigger aud_pagos_anuales after insert or update on public.pagos_anuales for each row execute function private.auditar('pago_anual', 'estado,motivo');

do $$ declare f text; begin
  foreach f in array array['public.pago_anual_candidatas(uuid,int)', 'public.pago_anual_pendientes(uuid,int)', 'public.pago_anual_opciones(uuid,text)', 'public.registrar_pago_anual(uuid,text,int,int)', 'public.cancelar_pago_anual(uuid,text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  foreach f in array array['private.anual_monto(uuid,text,date)', 'private.saldo_favor_fecha(public.saldos_favor)', 'private.anual_calculo(uuid,text,int,int)', 'private.anual_falta(uuid,text,int,int)', 'private.anual_cubrir(uuid)', 'private.anual_cubrir_condominio(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- 5. Funciones de producción: se cambia solo el fragmento ------------------------------------------------------------------
do $mig$
declare c record; d text; n int;
begin
  for c in select * from (values
    -- La cuota del mes nace con el descuento y se cubre sola
    (1, 'private.generar_cuotas_mes_core', $a$    u.cuota_mensual, (p_periodo + (p_dia - 1))$a$,
        $b$    coalesce(case when p_tipo = 'ordinaria' then private.anual_monto(u.condominio_id, u.numero, p_periodo) end, u.cuota_mensual), (p_periodo + (p_dia - 1))$b$),
    (2, 'private.generar_cuotas_mes_core', $a$  get diagnostics n = row_count;
  return n;$a$, $b$  get diagnostics n = row_count;
  if p_tipo = 'ordinaria' then perform private.anual_cubrir_condominio(p_cond); end if;
  return n;$b$),
    -- También si la administración genera el mes con un monto igual para todas
    (3, 'public.generar_cuotas_mes_monto', $a$    p_monto, (p_periodo + (p_dia - 1))$a$,
        $b$    coalesce(case when p_tipo = 'ordinaria' then private.anual_monto(u.condominio_id, u.numero, p_periodo) end, p_monto), (p_periodo + (p_dia - 1))$b$),
    (4, 'public.generar_cuotas_mes_monto', $a$  get diagnostics n = row_count;
  return n;$a$, $b$  get diagnostics n = row_count;
  if p_tipo = 'ordinaria' then perform private.anual_cubrir_condominio(p_condominio); end if;
  return n;$b$),
    -- Cada día, antes de los recargos: si algo falló al generar, se vuelve a intentar
    (5, 'private.automatizar_condominio', $a$  if r.auto_recargos and r.recargo_tipo$a$, $b$  perform private.anual_cubrir_condominio(r.condominio_id);
  if r.auto_recargos and r.recargo_tipo$b$),
    -- El vecino no recibe «Nueva cuota» por pagar
    (6, 'private.cuotas_avisar', $a$    perform private.avisar_unidad(new.condominio_id, new.unidad, 'Nueva cuota', $a$,
        $b$    if new.tipo = 'ordinaria' and private.anual_monto(new.condominio_id, new.unidad, new.periodo) is not null then return null; end if;
    perform private.avisar_unidad(new.condominio_id, new.unidad, 'Nueva cuota', $b$)
  ) v(orden, funcion, antes, despues) order by orden loop
    d := pg_get_functiondef(c.funcion::regproc);
    if position(c.despues in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, c.antes, ''))) / length(c.antes);
    if n <> 1 then raise exception 'pago_anual: el fragmento % aparece % veces en %', c.orden, n, c.funcion; end if;
    execute replace(d, c.antes, c.despues);
  end loop;
end $mig$;
