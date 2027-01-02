-- Lo que usa supabase/migrations/avisos_pago_tags.sql y no trae pruebas/pago-anual/base.sql: copia de producción al 01/01/2027. Datos inventados.
alter table public.avisos_pago add condominio_id uuid not null references public.condominios(id), add unidad text not null, add user_id uuid not null, add cuota_id uuid references public.cuotas(id) on delete set null,
  add monto numeric not null check (monto > 0), alter fecha set not null, add referencia text, add nota text, add comprobante text, add estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  add motivo text, add resuelto_por uuid, add resuelto_en timestamptz, add abono_folio text, add creado_en timestamptz not null default now(), add aplicado_sin_abono numeric;
alter table public.avisos_pago enable row level security;
alter table public.abonos drop constraint abonos_cuota_id_fkey, add foreign key (cuota_id) references public.cuotas(id) on delete cascade;
alter table public.cuentas add nombre text, add saldo_inicial numeric default 0, add fecha_saldo date default '2026-01-01', add activa boolean default true, add recibe_pagos boolean default true;
alter table public.cuotas add incidencia_id uuid, add fondo text, add proyecto_id uuid, add cancelada_motivo text;
create table public.reservaciones (id uuid default gen_random_uuid(), cuota_id uuid);
create table public.ingresos_varios (condominio_id uuid, fecha date, tipo text, concepto text, monto numeric, cuenta_id uuid, creado_en timestamptz default now());
create table public.devoluciones (condominio_id uuid, fecha date, unidad text, concepto text, referencia text, monto numeric, cuenta_id uuid, creado_en timestamptz default now());
create table public.categorias_gasto (id uuid, tipo text, nombre text);
create table public.gastos (condominio_id uuid, fecha date, pagado_en date, proveedor text, concepto text, categoria_id uuid, referencia text, monto numeric, cuenta_id uuid, estado text, creado_en timestamptz default now());
create table public.traspasos (condominio_id uuid, fecha date, concepto text, monto numeric, cuenta_origen uuid, cuenta_destino uuid, creado_en timestamptz default now());
create table public.convenios_pago (id uuid primary key, condominio_id uuid, unidad text, estado text, dias_espera int default 5, creado_en timestamptz default now());
create table public.convenio_cuotas (convenio_id uuid, cuota_id uuid, saldo_inicial numeric, pagado_inicial numeric);
create table public.convenio_pagos (convenio_id uuid, numero int, vence date, monto numeric);

create function private.es_miembro(cid uuid) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo') $$;
create function private.es_residente_de_unidad(cid uuid, u text) returns boolean language sql stable security definer set search_path to '' as $$ select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and rol = 'residente' and estado = 'activo' and unidad = u) $$;
create policy avisos_pago_ins on public.avisos_pago for insert to authenticated with check (user_id = (select auth.uid()) and estado = 'pendiente' and (select private.es_residente_de_unidad(condominio_id, unidad)));
create policy avisos_pago_sel on public.avisos_pago for select to authenticated using (user_id = (select auth.uid()) or (select private.tiene_rol(condominio_id, array['administrador','comite']::public.rol_tge[])));
create function private.notificar_usuario(p_user uuid, p_cond uuid, p_titulo text, p_cuerpo text, p_url text) returns void language sql security definer set search_path to '' as $$
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url) values (p_user, p_cond, p_titulo, p_cuerpo, p_url) $$;
create function private.avisar_roles(p_cond uuid, p_roles text[], p_titulo text, p_cuerpo text, p_url text) returns void language sql security definer set search_path to '' as $$
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
  select distinct i.user_id, p_cond, p_titulo, p_cuerpo, p_url from public.inscripciones i
  where i.condominio_id = p_cond and (i.rol::text = any (p_roles) or (i.comite and 'comite' = any (p_roles))) and i.estado = 'activo' and i.user_id is distinct from (select auth.uid()) $$;
CREATE FUNCTION private.avisos_pago_avisar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
begin
  if new.estado = 'pendiente' then
    perform private.avisar_roles(new.condominio_id, array['administrador'], 'Nuevo aviso de pago', 'Unidad ' || coalesce(new.unidad, '?') || ' avisa un pago de $' || to_char(new.monto, 'FM999,999,990.00'), '/admin/cobranza/avisos');
  end if;
  return null;
exception when others then return null;
end $function$;
create trigger avisos_pago_avisar after insert on public.avisos_pago for each row execute function private.avisos_pago_avisar();
CREATE FUNCTION private.registrar_pago_sin_ingreso(p_cuota uuid, p_monto numeric, p_fecha date, p_ref text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare c public.cuotas; v_saldo numeric; v_aplica numeric; v_extra numeric := 0; v_folio text;
begin
  select * into c from public.cuotas where id = p_cuota for update;
  if not found then raise exception 'Cuota no encontrada'; end if;
  if c.estado = 'cancelada' then raise exception 'La cuota está cancelada'; end if;
  v_saldo := c.monto + c.recargo - c.monto_pagado;
  if v_saldo <= 0.009 then raise exception 'La cuota ya está pagada'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  if p_monto > v_saldo + 0.99 then raise exception 'El monto (%) excede el saldo (%): sin ingreso no se puede dejar saldo a favor.', p_monto, v_saldo; end if;
  v_aplica := least(p_monto, v_saldo);
  v_extra := round(p_monto - v_aplica, 2);
  v_folio := private.aplicar_abono(p_cuota, v_aplica, 'otro', p_ref, p_fecha, null, 'Confirmado sin ingreso (el dinero ya está registrado en otra parte)', (select auth.uid()));
  update public.abonos set sin_ingreso = true where condominio_id = c.condominio_id and cuota_id = p_cuota and folio = v_folio;
  if v_extra > 0 and v_extra < 1 then
    update public.abonos set monto = monto + v_extra where condominio_id = c.condominio_id and cuota_id = p_cuota and folio = v_folio;
    update public.cuotas set monto_pagado = monto_pagado + v_extra where id = p_cuota;
  end if;
  return v_folio;
end $function$;
