-- Lo mínimo de producción para probar supabase/migrations/pago_anual.sql: las funciones son copia de las vivas al 29/12/2026. Datos inventados.
create schema auth; create schema private;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;
grant usage on schema public, private, auth to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('prueba.uid', true), '')::uuid $$;
create type public.rol_tge as enum ('superadmin','administrador','comite','contador','vigilante','residente');
create table public.condominios (id uuid primary key, nombre text, estatus text default 'activo');
create table public.inscripciones (user_id uuid, condominio_id uuid, rol public.rol_tge, estado text default 'activo', unidad text, comite boolean default false);
create table public.unidades (id uuid primary key default gen_random_uuid(), condominio_id uuid, numero text, cuota_mensual numeric not null default 0, activa boolean not null default true, propietario text);
create table public.avisos_pago (id uuid primary key default gen_random_uuid(), fecha date);
create table public.cobranza_reglas (condominio_id uuid primary key, activa boolean default true, recargo_tipo text default 'fijo_unico', recargo_valor numeric default 200, dias_gracia int default 30,
  auto_generar_cuotas boolean default true, dia_generacion int default 1, dia_vencimiento int default 10, auto_recargos boolean default true, auto_recordatorios boolean default false, recargo_mes_siguiente_desde date default '2026-11-01');
create table public.cuotas (id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, concepto text not null, monto numeric not null, vence date not null, estado text not null default 'pendiente', folio text,
  pagada_en timestamptz, creado_en timestamptz not null default now(), tipo text not null default 'ordinaria', periodo date, monto_pagado numeric not null default 0, recargo numeric not null default 0, cancelada_en timestamptz, importada boolean not null default false, recargo_condonado boolean not null default false);
create table public.cuentas (id uuid primary key, condominio_id uuid);
create table public.abonos (id uuid primary key default gen_random_uuid(), condominio_id uuid not null, cuota_id uuid not null references public.cuotas(id), monto numeric not null check (monto > 0), metodo text not null, referencia text, cuenta_id uuid, fecha date not null, folio text not null, nota text, registrado_por uuid, creado_en timestamptz default now(), sin_ingreso boolean not null default false, unique (condominio_id, folio));
create table public.saldos_favor (id uuid primary key default gen_random_uuid(), condominio_id uuid not null, unidad text not null, monto numeric not null check (monto > 0), aplicado numeric not null default 0, origen_folio text, aviso_id uuid references public.avisos_pago(id), nota text, creado_en timestamptz not null default now(), ingreso_registrado boolean not null default false, check (aplicado >= 0 and aplicado <= monto));
create table public.automatizacion_log (id uuid primary key default gen_random_uuid(), condominio_id uuid, fecha date, accion text, cantidad int not null default 0, detalle text);
create table public.notificaciones (user_id uuid, condominio_id uuid, titulo text, cuerpo text, url text, creado_en timestamptz default now());
create table public.auditoria (entidad text, accion text);
create table private.folios (condominio_id uuid, anio int, ultimo int, primary key (condominio_id, anio));
create table private.reloj (hoy date); insert into private.reloj values ('2026-12-29');
create table private.convenidas (cuota uuid);

-- Reloj de prueba en lugar de la fecha real
create function private.hoy_mx() returns date language sql stable as $$ select hoy from private.reloj $$;
create function private.nombre_mes(d date) returns text language sql immutable as $$ select (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from d)::int] || ' de ' || extract(year from d)::int $$;
create function private.en_convenio_abierto(p uuid) returns boolean language sql stable as $$ select exists (select 1 from private.convenidas where cuota = p) $$;
create function private.es_superadmin() returns boolean language sql stable as $$ select false $$;
create function private.generar_recordatorios_core(c uuid) returns int language sql as $$ select 0 $$;
create function private.auditar() returns trigger language plpgsql as $$ begin insert into public.auditoria values (tg_argv[0], tg_op); return coalesce(new, old); end $$;
create function private.tiene_rol(cid uuid, roles public.rol_tge[]) returns boolean language sql stable security definer set search_path to '' as $function$
  select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo' and (rol = any(roles) or (comite and rol = 'residente' and 'comite'::public.rol_tge = any(roles)))) $function$;
create function private.es_propietario_de_unidad(cid uuid, u text) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and rol = 'residente' and unidad = u) $$;

CREATE FUNCTION private.siguiente_folio(cid uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare n int; a int := extract(year from now())::int;
begin
  insert into private.folios (condominio_id, anio, ultimo) values (cid, a, 1)
  on conflict (condominio_id, anio) do update set ultimo = private.folios.ultimo + 1
  returning ultimo into n;
  return 'R-' || a || '-' || lpad(n::text, 5, '0');
end $function$;
CREATE FUNCTION private.aplicar_abono(p_cuota uuid, p_monto numeric, p_metodo text, p_ref text, p_fecha date, p_cuenta uuid, p_nota text, p_user uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare c public.cuotas; saldo numeric; f text;
begin
  select * into c from public.cuotas where id = p_cuota for update;
  if not found then raise exception 'Cuota no encontrada'; end if;
  if c.estado = 'cancelada' then raise exception 'La cuota está cancelada'; end if;
  saldo := c.monto + c.recargo - c.monto_pagado;
  if saldo <= 0 then raise exception 'La cuota ya está pagada'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  if p_monto > saldo + 0.009 then raise exception 'El abono (%) excede el saldo (%)', p_monto, saldo; end if;
  if p_cuenta is not null and not exists (select 1 from public.cuentas where id = p_cuenta and condominio_id = c.condominio_id) then
    raise exception 'Cuenta inválida';
  end if;
  f := private.siguiente_folio(c.condominio_id);
  insert into public.abonos (condominio_id, cuota_id, monto, metodo, referencia, cuenta_id, fecha, folio, nota, registrado_por)
    values (c.condominio_id, c.id, p_monto, p_metodo, nullif(trim(p_ref), ''), p_cuenta, coalesce(p_fecha, current_date), f, nullif(trim(p_nota), ''), p_user);
  update public.cuotas set
    monto_pagado = monto_pagado + p_monto,
    estado = case when monto_pagado + p_monto >= monto + recargo - 0.009 then 'pagada' else estado end,
    pagada_en = case when monto_pagado + p_monto >= monto + recargo - 0.009 then now() else pagada_en end,
    folio = case when monto_pagado + p_monto >= monto + recargo - 0.009 then f else folio end
  where id = c.id;
  return f;
end $function$;
CREATE FUNCTION private.generar_cuotas_mes_core(p_cond uuid, p_periodo date, p_dia integer, p_tipo text, p_concepto text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare n int;
begin
  insert into public.cuotas (condominio_id, unidad, concepto, monto, vence, periodo, tipo)
  select u.condominio_id, u.numero,
    coalesce(nullif(trim(p_concepto), ''), case p_tipo when 'fondo_reserva' then 'Fondo de reserva' else 'Cuota ordinaria' end) || ' ' || private.nombre_mes(p_periodo),
    u.cuota_mensual, (p_periodo + (p_dia - 1)), p_periodo, p_tipo
  from public.unidades u
  where u.condominio_id = p_cond and u.activa and u.cuota_mensual > 0
    and not exists (select 1 from public.cuotas q where q.condominio_id = p_cond and q.unidad = u.numero
      and q.periodo = p_periodo and q.tipo = p_tipo and q.estado <> 'cancelada');
  get diagnostics n = row_count;
  return n;
end $function$;
CREATE FUNCTION public.generar_cuotas_mes_monto(p_condominio uuid, p_periodo date, p_dia integer, p_tipo text, p_concepto text, p_monto numeric) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare n int;
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p_tipo not in ('ordinaria','fondo_reserva') then raise exception 'Tipo de cuota inválido'; end if;
  if p_dia < 1 or p_dia > 28 then raise exception 'El día de vencimiento debe estar entre 1 y 28'; end if;
  if p_periodo <> date_trunc('month', p_periodo)::date then raise exception 'El periodo debe ser el primer día del mes'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor a cero'; end if;
  insert into public.cuotas (condominio_id, unidad, concepto, monto, vence, periodo, tipo)
  select u.condominio_id, u.numero,
    coalesce(nullif(trim(p_concepto), ''), case p_tipo when 'fondo_reserva' then 'Fondo de reserva' else 'Cuota ordinaria' end) || ' ' || private.nombre_mes(p_periodo),
    p_monto, (p_periodo + (p_dia - 1)), p_periodo, p_tipo
  from public.unidades u
  where u.condominio_id = p_condominio and u.activa
    and not exists (select 1 from public.cuotas q where q.condominio_id = p_condominio and q.unidad = u.numero
      and q.periodo = p_periodo and q.tipo = p_tipo and q.estado <> 'cancelada');
  get diagnostics n = row_count;
  return n;
end $function$;
CREATE FUNCTION private.aplicar_recargos_core(p_condominio uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare r public.cobranza_reglas; n int; hoy date := private.hoy_mx();
begin
  select * into r from public.cobranza_reglas where condominio_id = p_condominio;
  update public.cuotas c set recargo = r.recargo_valor
    where c.condominio_id = p_condominio and c.estado not in ('pagada','cancelada') and not c.importada and not c.recargo_condonado and c.recargo <> r.recargo_valor
      and c.tipo = 'ordinaria' and c.periodo >= r.recargo_mes_siguiente_desde and hoy >= (date_trunc('month', c.periodo) + interval '1 month')::date and c.monto + c.recargo - c.monto_pagado > 0.009;
  get diagnostics n = row_count;
  return n;
end $function$;
CREATE FUNCTION private.automatizar_condominio(r public.cobranza_reglas) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare n int; hoy date := private.hoy_mx(); mes_actual date := date_trunc('month', private.hoy_mx())::date;
begin
  if r.auto_generar_cuotas and extract(day from hoy) >= r.dia_generacion
     and not exists (select 1 from public.cuotas q where q.condominio_id = r.condominio_id and q.periodo = mes_actual and q.tipo = 'ordinaria' and q.estado <> 'cancelada') then
    begin
      n := private.generar_cuotas_mes_core(r.condominio_id, mes_actual, r.dia_vencimiento, 'ordinaria', null);
      insert into public.automatizacion_log (condominio_id, fecha, accion, cantidad, detalle)
        values (r.condominio_id, hoy, 'generar_cuotas', n, case when n = 0 then 'No hay unidades activas con cuota mensual' else 'Cuotas de ' || private.nombre_mes(mes_actual) end);
    exception when others then
      insert into public.automatizacion_log (condominio_id, fecha, accion, detalle) values (r.condominio_id, hoy, 'error', 'generar_cuotas: ' || sqlerrm);
    end;
  end if;
  if r.auto_recargos and r.recargo_tipo <> 'ninguno' then
    begin
      n := private.aplicar_recargos_core(r.condominio_id);
      if n > 0 then insert into public.automatizacion_log (condominio_id, fecha, accion, cantidad) values (r.condominio_id, hoy, 'aplicar_recargos', n); end if;
    exception when others then
      insert into public.automatizacion_log (condominio_id, fecha, accion, detalle) values (r.condominio_id, hoy, 'error', 'aplicar_recargos: ' || sqlerrm);
    end;
  end if;
end $function$;
CREATE FUNCTION private.avisar_unidad(p_cond uuid, p_unidad text, p_titulo text, p_cuerpo text, p_url text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
  select distinct i.user_id, p_cond, p_titulo, p_cuerpo, p_url from public.inscripciones i
  where i.condominio_id = p_cond and i.rol = 'residente' and i.estado = 'activo' and i.unidad = p_unidad and i.user_id is distinct from (select auth.uid())
$function$;
CREATE FUNCTION private.cuotas_avisar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
begin
  if tg_op = 'INSERT' and coalesce(new.importada, false) = false and new.cancelada_en is null and new.unidad is not null then
    perform private.avisar_unidad(new.condominio_id, new.unidad, 'Nueva cuota', new.concepto || ' · $' || to_char(new.monto, 'FM999,999,990.00') || ' · vence ' || new.vence::text, '/residente/perfil');
  elsif tg_op = 'UPDATE' and coalesce(new.recargo, 0) > coalesce(old.recargo, 0) and new.unidad is not null then
    perform private.avisar_unidad(new.condominio_id, new.unidad, 'Recargo por pago vencido', new.concepto || ' · recargo de $' || to_char(new.recargo - coalesce(old.recargo, 0), 'FM999,999,990.00'), '/residente/perfil');
  end if;
  return null;
end $function$;
CREATE FUNCTION public.aplicar_saldo_favor(p_cuota uuid) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare c public.cuotas; saldo numeric; total numeric := 0; s record; toma numeric; f text;
begin
  select * into c from public.cuotas where id = p_cuota for update;
  if not found then raise exception 'Cuota no encontrada'; end if;
  if not (select private.tiene_rol(c.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  saldo := c.monto + c.recargo - c.monto_pagado;
  if c.estado = 'cancelada' or saldo <= 0.009 then raise exception 'La cuota no tiene saldo por pagar.'; end if;
  for s in select * from public.saldos_favor where condominio_id = c.condominio_id and unidad = c.unidad and monto - aplicado > 0.009 order by creado_en for update loop
    exit when saldo <= 0.009;
    toma := least(s.monto - s.aplicado, saldo);
    f := private.aplicar_abono(p_cuota, toma, 'otro', s.origen_folio, private.hoy_mx(), null, 'Saldo a favor' || coalesce(' (excedente del folio ' || s.origen_folio || ')', ''), (select auth.uid()));
    if s.ingreso_registrado then update public.abonos set sin_ingreso = true where condominio_id = c.condominio_id and folio = f; end if;
    update public.saldos_favor set aplicado = aplicado + toma where id = s.id;
    saldo := saldo - toma; total := total + toma;
  end loop;
  if total <= 0 then raise exception 'La unidad no tiene saldo a favor.'; end if;
  return total;
end $function$;
create trigger cuotas_avisar after insert or update on public.cuotas for each row execute function private.cuotas_avisar();
