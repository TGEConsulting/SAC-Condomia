-- Convenios de pago: la casa pide, el Presidente autoriza, el bloqueo se quita con el primer pago registrado y regresa solo si no cumple.
-- Aditivo. Al aplicarse no cambia ningún bloqueo: no hay convenios y la marca manual sigue valiendo hasta que se le ponga fecha.
-- Reescribe con la misma firma dos funciones de producción (private.bloqueo_unidad y private.aplicar_recargos_core): antes de aplicar,
-- comparar su definición viva con la de aquí.
-- Aplicar antes de publicar el código: las pantallas leen estas tablas y funciones.
-- Para deshacer: select cron.unschedule('convenios-diario'); y volver a crear las dos funciones sin las partes marcadas «Convenio».

-- 1. Reglas por condominio -------------------------------------------------------------------------------------------------------------
alter table public.cobranza_reglas
  add column if not exists convenio_max_pagos int not null default 8 check (convenio_max_pagos between 2 and 36),
  add column if not exists convenio_dias_espera int not null default 5 check (convenio_dias_espera between 0 and 30),
  add column if not exists convenio_cuotas_revision int not null default 6 check (convenio_cuotas_revision between 1 and 60),
  add column if not exists convenio_meses_renovar int not null default 12 check (convenio_meses_renovar between 0 and 60),
  add column if not exists convenio_marca_hasta date;
comment on column public.cobranza_reglas.convenio_max_pagos is 'Pagos mensuales que puede autorizar el Presidente; más, solo con acuerdo de Asamblea.';
comment on column public.cobranza_reglas.convenio_dias_espera is 'Días naturales después de la fecha de pago antes de que regrese el bloqueo.';
comment on column public.cobranza_reglas.convenio_cuotas_revision is 'Desde cuántas cuotas vencidas se pide la confirmación del abogado para autorizar.';
comment on column public.cobranza_reglas.convenio_meses_renovar is 'Meses en que solo cabe un convenio nuevo después de un incumplimiento.';
comment on column public.cobranza_reglas.convenio_marca_hasta is 'Último día en que vale la marca manual de convenio (unidades.convenio_pago y convenio_fondo). Nulo: sin límite.';

drop trigger if exists aud_reglas on public.cobranza_reglas;
create trigger aud_reglas after insert or update on public.cobranza_reglas for each row execute function private.auditar('reglas',
  'activa,dias_antes,canales,recargo_tipo,recargo_valor,dias_gracia,auto_generar_cuotas,dia_generacion,dia_vencimiento,auto_recargos,auto_recordatorios,convenio_max_pagos,convenio_dias_espera,convenio_cuotas_revision,convenio_meses_renovar,convenio_marca_hasta');

-- 2. Secretario: solo autoriza el convenio de la casa del Presidente. Lo nombra el superadministrador, como al Presidente --------------
alter table public.inscripciones add column if not exists secretario boolean not null default false;
comment on column public.inscripciones.secretario is 'Autoriza el convenio de pago de la casa del Presidente. No da ningún otro permiso.';

create or replace function private.inscripciones_proteger()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if (select auth.uid()) is not null and not (select private.es_superadmin()) then
    if (tg_op = 'INSERT' and new.presidente) or (tg_op = 'UPDATE' and new.presidente is distinct from old.presidente) then
      raise exception 'Solo el superadministrador puede nombrar al Presidente';
    end if;
    if (tg_op = 'INSERT' and new.secretario) or (tg_op = 'UPDATE' and new.secretario is distinct from old.secretario) then
      raise exception 'Solo el superadministrador puede nombrar al Secretario';
    end if;
    -- El nombramiento es de una persona: no se pasa a otra cuenta, a otro rol ni a otro condominio
    if tg_op = 'UPDATE' and (old.presidente or old.secretario) and (new.user_id, new.condominio_id, new.rol) is distinct from (old.user_id, old.condominio_id, old.rol) then
      raise exception 'Solo el superadministrador puede cambiar al Presidente o al Secretario';
    end if;
  end if;
  return new;
end $function$;

-- 3. Tablas ----------------------------------------------------------------------------------------------------------------------------
create table if not exists public.convenios_pago (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  estado text not null default 'solicitado' check (estado in ('solicitado','contrapropuesta','autorizado','rechazado','cancelado','incumplido','cumplido')),
  origen text not null default 'residente' check (origen in ('residente','administracion')),
  -- Adeudo que se reconoce al firmar
  adeudo numeric not null check (adeudo > 0),
  adeudo_cuotas numeric not null default 0,
  adeudo_recargos numeric not null default 0,
  adeudo_fondo numeric not null default 0,
  cuotas_vencidas int not null default 0,
  -- Plan
  num_pagos int not null check (num_pagos between 1 and 60),
  dia_pago int check (dia_pago between 1 and 28),
  dias_espera int not null check (dias_espera between 0 and 30),
  prop_num_pagos int, prop_dia int, prop_motivo text,
  -- Firma
  solicitado_por uuid references auth.users(id) on delete set null,
  propietario text, correo text,
  firma text, firmado_en timestamptz, firma_ip text, firma_agente text,
  texto text not null, texto_hash text not null,
  papel_ruta text,
  -- Decisión
  acuerdo_asamblea text, revision_legal text,
  autorizado_por uuid references auth.users(id) on delete set null, autorizado_como text, resuelto_en timestamptz, motivo text,
  liberado_en timestamptz, incumplido_en timestamptz, cumplido_en timestamptz, reactivado_en timestamptz,
  creado_en timestamptz not null default now()
);
comment on table public.convenios_pago is 'Convenio de pago de una casa. Solo se escribe con las funciones de esta migración.';
create unique index if not exists convenios_pago_uno_abierto on public.convenios_pago (condominio_id, unidad) where estado in ('solicitado','contrapropuesta','autorizado');
create index if not exists convenios_pago_condominio on public.convenios_pago (condominio_id, creado_en desc);

create table if not exists public.convenio_pagos (
  convenio_id uuid not null references public.convenios_pago(id) on delete cascade,
  numero int not null, vence date not null, monto numeric not null check (monto > 0),
  primary key (convenio_id, numero)
);
-- Foto de lo que se debía al firmar. Sin llave foránea a cuotas: borrar una cuota no debe borrar ni frenar el convenio.
create table if not exists public.convenio_cuotas (
  convenio_id uuid not null references public.convenios_pago(id) on delete cascade,
  cuota_id uuid not null, concepto text not null, saldo_inicial numeric not null, pagado_inicial numeric not null,
  primary key (convenio_id, cuota_id)
);
create index if not exists convenio_cuotas_cuota on public.convenio_cuotas (cuota_id);
-- Cada aviso se manda una sola vez. El correo lo envía /api/cron/convenios: también llega a las casas sin cuenta.
create table if not exists public.convenio_avisos (
  convenio_id uuid not null references public.convenios_pago(id) on delete cascade,
  clave text not null, titulo text not null, cuerpo text not null,
  creado_en timestamptz not null default now(), correo_en timestamptz, correo_intentos int not null default 0,
  primary key (convenio_id, clave)
);
create index if not exists convenio_avisos_por_enviar on public.convenio_avisos (creado_en) where correo_en is null;

alter table public.convenios_pago enable row level security;
alter table public.convenio_pagos enable row level security;
alter table public.convenio_cuotas enable row level security;
alter table public.convenio_avisos enable row level security;
revoke all on public.convenios_pago, public.convenio_pagos, public.convenio_cuotas, public.convenio_avisos from anon, authenticated;
grant all on public.convenios_pago, public.convenio_pagos, public.convenio_cuotas, public.convenio_avisos to service_role;

-- 4. Quién puede qué -------------------------------------------------------------------------------------------------------------------
-- La casa es de esta persona: tiene su cuenta ahí o su correo está entre los contactos de la casa.
create or replace function private.es_su_casa(p_user uuid, cid uuid, u text)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones i where i.user_id = p_user and i.condominio_id = cid and i.estado = 'activo' and i.unidad = u)
    or exists (select 1 from public.contactos_unidad c join auth.users a on lower(a.email) = lower(c.correo) where a.id = p_user and c.condominio_id = cid and c.unidad = u)
$$;
create or replace function private.es_casa_del_presidente(cid uuid, u text)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones p where p.condominio_id = cid and p.estado = 'activo' and p.rol = 'administrador' and p.presidente
    and private.es_su_casa(p.user_id, cid, u))
$$;
create or replace function private.es_secretario(cid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo' and secretario)
$$;
-- Autoriza el Presidente; el de la casa del Presidente, el Secretario. Nadie autoriza el suyo. Nulo: no puede.
create or replace function private.resuelve_convenio_como(cid uuid, u text)
 returns text language sql stable security definer set search_path to ''
as $$
  select case
    when (select auth.uid()) is null or private.es_su_casa((select auth.uid()), cid, u) then null
    when private.es_casa_del_presidente(cid, u) then case when private.es_secretario(cid) then 'Secretario' end
    when private.es_presidente(cid) then 'Presidente'
  end
$$;
create or replace function private.ve_convenio(cid uuid, u text)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select private.es_propietario_de_unidad(cid, u)
    or private.tiene_rol(cid, array['administrador']::public.rol_tge[])
    or private.es_superadmin()
    or (private.es_secretario(cid) and private.es_casa_del_presidente(cid, u))
$$;

-- 5. Cálculo ---------------------------------------------------------------------------------------------------------------------------
create or replace function private.pesos(n numeric) returns text language sql immutable set search_path to '' as $$ select '$' || to_char(n, 'FM999,999,990.00') $$;
create or replace function private.fecha_larga(d date) returns text language sql immutable set search_path to ''
as $$
  select extract(day from d)::int || ' de ' || (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from d)::int] || ' de ' || extract(year from d)::int
$$;

-- Lo que entra a un convenio: lo mismo que bloquea (ordinarias de meses anteriores, extraordinarias vencidas y todo el fondo de reserva).
create or replace function private.cuotas_para_convenio(cid uuid, u text)
 returns table (id uuid, concepto text, tipo text, saldo numeric, recargo numeric, pagado numeric, vence date)
 language sql stable security definer set search_path to ''
as $$
  select c.id, c.concepto, c.tipo, c.monto + c.recargo - c.monto_pagado, least(c.recargo, c.monto + c.recargo - c.monto_pagado), c.monto_pagado, c.vence
  from public.cuotas c
  where c.condominio_id = cid and c.unidad = u and c.estado in ('pendiente','vencida') and c.monto + c.recargo - c.monto_pagado > 0.009
    and ((c.tipo = 'ordinaria' and c.vence < private.hoy_mx() and c.periodo < date_trunc('month', private.hoy_mx())::date)
      or (c.tipo = 'extraordinaria' and c.vence < private.hoy_mx())
      or c.tipo = 'fondo_reserva')
$$;

-- Cómo va un convenio en la fecha p_hoy, con los pagos registrados hasta ahora.
-- «limite» es lo que ya pasó sus días de espera; «vencido», lo que ya pasó su fecha.
create or replace function private.convenio_calculo(p_id uuid, p_hoy date)
 returns table (avance numeric, total numeric, saldo_cuotas numeric, liberado boolean, falta_vencido numeric, falta_limite numeric, nuevas_vencido numeric, nuevas_limite numeric, avisado numeric, limite date)
 language sql stable security definer set search_path to ''
as $$
  with c as (select * from public.convenios_pago where id = p_id),
  a0 as (
    -- Una cuota cancelada o borrada ya no se debe. Un recargo o un ajuste posterior no baja lo ya pagado.
    select coalesce(sum(case when q.id is null or q.estado = 'cancelada' or q.monto + q.recargo - q.monto_pagado <= 0.009 then cc.saldo_inicial
        else least(cc.saldo_inicial, greatest(q.monto_pagado - cc.pagado_inicial, cc.saldo_inicial - (q.monto + q.recargo - q.monto_pagado), 0)) end), 0) avance,
      -- Solo el dinero que entró: condonar o cancelar no cuenta como primer pago
      coalesce(sum(greatest(q.monto_pagado - cc.pagado_inicial, 0)), 0) dinero,
      coalesce(sum(case when q.id is null or q.estado = 'cancelada' then 0 else greatest(q.monto + q.recargo - q.monto_pagado, 0) end), 0) saldo
    from public.convenio_cuotas cc left join public.cuotas q on q.id = cc.cuota_id where cc.convenio_id = p_id),
  p as (
    select coalesce(sum(monto), 0) total,
      coalesce(sum(monto) filter (where vence < p_hoy), 0) vencido,
      coalesce(sum(monto) filter (where vence + (select dias_espera from c) < p_hoy), 0) limite,
      min(monto) filter (where numero = 1) primero
    from public.convenio_pagos where convenio_id = p_id),
  -- Si después de firmar se le subió el recargo a una cuota, el dinero que se llevó ese recargo también cuenta para el plan
  a as (select greatest(a0.avance, least(a0.dinero, p.total)) avance, a0.dinero, a0.saldo from a0, p),
  -- Cuotas nuevas: la ordinaria se debe hasta que termina su mes, igual que en el bloqueo
  n as (
    select q.monto + q.recargo - q.monto_pagado saldo,
      case when q.tipo = 'ordinaria' then greatest(q.vence, (date_trunc('month', q.periodo) + interval '1 month - 1 day')::date) else q.vence end vence
    from public.cuotas q, c
    where q.condominio_id = c.condominio_id and q.unidad = c.unidad and q.estado in ('pendiente','vencida') and q.tipo in ('ordinaria','extraordinaria','fondo_reserva')
      -- El bloqueo no cuenta las ordinarias sin periodo; aquí tampoco
      and (q.tipo <> 'ordinaria' or q.periodo is not null)
      and q.monto + q.recargo - q.monto_pagado > 0.009 and not exists (select 1 from public.convenio_cuotas x where x.convenio_id = p_id and x.cuota_id = q.id)),
  t as (
    select coalesce(sum(saldo) filter (where vence < p_hoy), 0) vencido, coalesce(sum(saldo) filter (where vence + (select dias_espera from c) < p_hoy), 0) limite,
      min(vence) filter (where vence < p_hoy) desde from n),
  -- Un pago ya avisado con su comprobante detiene el regreso del bloqueo hasta que Administración lo revise
  v as (select coalesce(sum(w.monto), 0) avisado from public.avisos_pago w, c where w.condominio_id = c.condominio_id and w.unidad = c.unidad and w.estado = 'pendiente' and w.creado_en >= c.creado_en)
  select a.avance, p.total, a.saldo, p.primero is not null and (a.dinero >= p.primero - 0.009 or a.saldo <= 0.009),
    greatest(p.vencido - a.avance, 0), greatest(p.limite - a.avance, 0), t.vencido, t.limite, v.avisado,
    -- Último día para ponerse al corriente: el del primer atraso
    least(
      (select min(x.vence) from (select vence, sum(monto) over (order by numero) acum from public.convenio_pagos where convenio_id = p_id) x where x.vence < p_hoy and x.acum > a.avance + 0.009),
      t.desde) + (select dias_espera from c)
  from a, p, t, v
$$;

-- Lo que un convenio le hace hoy al bloqueo de la casa. «libera»: autorizado, con su primer pago registrado y sin atrasos fuera de los días de espera.
-- «bloquea»: no cumplió y todavía debe parte de lo que firmó, aunque lo que falte sea menos de los meses que bloquean a las demás.
-- Lo llama el registro de pagos (por los tags): un error aquí nunca debe detenerlo.
create or replace function private.convenio_efecto(cid uuid, u text)
 returns text language plpgsql stable security definer set search_path to ''
as $$
declare c record;
begin
  select v.estado, v.liberado_en, k.* into c from public.convenios_pago v cross join lateral private.convenio_calculo(v.id, private.hoy_mx()) k
    where v.condominio_id = cid and v.unidad = u and v.estado in ('autorizado','incumplido','cumplido') order by v.estado = 'autorizado' desc, v.creado_en desc limit 1;
  if not found or c.estado = 'cumplido' then return null; end if;
  if c.estado = 'autorizado' and c.liberado and c.falta_limite + c.nuevas_limite <= c.avisado + 0.009 then return 'libera'; end if;
  if c.saldo_cuotas > 0.009 and (c.estado = 'incumplido' or c.liberado_en is not null) then return 'bloquea'; end if;
  return null;
exception when others then raise warning 'convenio_efecto % %: %', cid, u, sqlerrm; return null;
end $$;

-- 6. Bloqueo: la misma función de siempre, con dos partes nuevas marcadas «Convenio» ---------------------------------------------------------
create or replace function private.bloqueo_unidad(cid uuid, u text)
 returns table(por_morosidad boolean, por_fondo boolean, fondo_desde date, saldo_morosidad numeric, saldo_fondo numeric, meses_adeudo integer, moroso boolean, convenio boolean, fondo_vencido boolean, convenio_fondo boolean)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  hoy date := private.hoy_mx();
  mes date := date_trunc('month', private.hoy_mx())::date;
  r public.cobranza_reglas;
  hay boolean;
  d_ord date; d_ext date; d_f1 date; d_f2 date; umbral numeric; min_meses int;
  s_ord numeric; s_ext numeric; s_fon numeric; meses int; desde date; ord_ok boolean; ext_ok boolean; conv boolean; conv_f boolean; f_venc boolean; efecto text;
begin
  select * into r from public.cobranza_reglas where condominio_id = cid;
  hay := found;
  d_ord := case when hay then r.bloqueo_ordinarias_desde else date '2026-01-01' end;
  d_ext := case when hay then r.bloqueo_extraordinarias_desde else date '2026-01-01' end;
  d_f1  := case when hay then r.bloqueo_fondo_desde else date '2026-11-01' end;
  d_f2  := case when hay then r.bloqueo_fondo_segunda_desde else date '2027-01-01' end;
  umbral := case when hay then r.bloqueo_fondo_umbral else 1000 end;
  min_meses := case when hay then r.bloqueo_ordinarias_meses else 1 end;
  select coalesce(un.convenio_pago, false), coalesce(un.convenio_fondo, false) into conv, conv_f
    from public.unidades un where un.condominio_id = cid and un.numero = u;
  conv := coalesce(conv, false);
  conv_f := coalesce(conv_f, false);
  -- Convenio: la marca manual deja de valer después de su último día, si el condominio puso uno
  if hay and r.convenio_marca_hasta is not null and hoy > r.convenio_marca_hasta then
    conv := false;
    conv_f := false;
  end if;

  select
    coalesce(sum(c.monto + c.recargo - c.monto_pagado) filter (where c.tipo = 'ordinaria' and c.vence < hoy and c.periodo < mes), 0),
    coalesce(sum(c.monto + c.recargo - c.monto_pagado) filter (where c.tipo = 'extraordinaria' and c.vence < hoy), 0),
    coalesce(sum(c.monto + c.recargo - c.monto_pagado) filter (where c.tipo = 'fondo_reserva'), 0),
    count(distinct c.periodo) filter (where c.tipo = 'ordinaria' and c.vence < hoy and c.periodo < mes)::int
  into s_ord, s_ext, s_fon, meses
  from public.cuotas c
  where c.condominio_id = cid and c.unidad = u and c.estado in ('pendiente','vencida') and c.monto + c.recargo - c.monto_pagado > 0;

  ord_ok := d_ord is not null and hoy >= d_ord and meses >= min_meses and s_ord > 0.009;
  ext_ok := d_ext is not null and hoy >= d_ext and s_ext > 0.009;
  desde := case when s_fon > umbral + 0.009 then d_f1 when s_fon > 0.009 then d_f2 end;
  f_venc := desde is not null and desde <= hoy;
  -- Convenio: uno solo cubre morosidad y fondo. Libera mientras la casa cumpla y la vuelve a bloquear si no. Solo se consulta si debe algo
  if s_ord + s_ext + s_fon > 0.009 then
    efecto := private.convenio_efecto(cid, u);
    if efecto = 'libera' then
      conv := true;
      conv_f := true;
    elsif efecto = 'bloquea' then
      ord_ok := ord_ok or s_ord > 0.009;
      ext_ok := ext_ok or s_ext > 0.009;
      if s_fon > 0.009 then
        f_venc := true;
        desde := least(coalesce(desde, hoy), hoy);
      end if;
    end if;
  end if;
  return query select
    ((ord_ok or ext_ok) and not conv),
    (f_venc and not conv_f),
    desde,
    (case when ord_ok then s_ord else 0 end) + (case when ext_ok then s_ext else 0 end),
    s_fon,
    meses,
    (ord_ok or ext_ok),
    conv,
    f_venc,
    conv_f;
end $function$;

-- 7. Recargos: las cuotas de un convenio abierto no suman recargos nuevos, para que el total firmado no cambie --------------------------
create or replace function private.en_convenio_abierto(p_cuota uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.convenio_cuotas cc join public.convenios_pago c on c.id = cc.convenio_id where cc.cuota_id = p_cuota and c.estado in ('solicitado','contrapropuesta','autorizado'))
$$;
create or replace function private.aplicar_recargos_core(p_condominio uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r public.cobranza_reglas; n int; hoy date := private.hoy_mx();
begin
  select * into r from public.cobranza_reglas where condominio_id = p_condominio;
  if not found or r.recargo_tipo = 'ninguno' or r.recargo_valor <= 0 then return 0; end if;
  if r.recargo_tipo = 'fijo_unico' then
    update public.cuotas c set recargo = r.recargo_valor
    where c.condominio_id = p_condominio and c.estado not in ('pagada','cancelada') and not c.importada and not c.recargo_condonado
      and c.recargo <> r.recargo_valor
      and not private.en_convenio_abierto(c.id) -- Convenio
      and (
        (r.recargo_mes_siguiente_desde is not null and c.tipo = 'ordinaria' and c.periodo >= r.recargo_mes_siguiente_desde
          and hoy >= (date_trunc('month', c.periodo) + interval '1 month')::date
          and c.monto + c.recargo - c.monto_pagado > 0.009)
        or
        ((r.recargo_mes_siguiente_desde is null or c.tipo <> 'ordinaria' or c.periodo is null or c.periodo < r.recargo_mes_siguiente_desde)
          and (select count(distinct date_trunc('month', coalesce(q2.periodo, q2.vence))) from public.cuotas q2 where q2.condominio_id = c.condominio_id and q2.unidad = c.unidad and q2.estado not in ('pagada','cancelada') and q2.tipo <> 'fondo_reserva' and q2.vence < hoy and q2.monto + q2.recargo - q2.monto_pagado > 0.009) >= 2
          and (hoy - c.vence) >= r.dias_gracia)
      );
  else
    update public.cuotas c set recargo = round(
        (case r.recargo_tipo when 'porcentaje' then c.monto * r.recargo_valor / 100 else r.recargo_valor end)
        * ceil((hoy - (c.vence + r.dias_gracia))::numeric / 30), 2)
    where c.condominio_id = p_condominio and c.estado not in ('pagada','cancelada') and not c.importada and not c.recargo_condonado
      and not private.en_convenio_abierto(c.id) -- Convenio
      and (select count(distinct date_trunc('month', coalesce(q2.periodo, q2.vence))) from public.cuotas q2 where q2.condominio_id = c.condominio_id and q2.unidad = c.unidad and q2.estado not in ('pagada','cancelada') and q2.tipo <> 'fondo_reserva' and q2.vence < hoy and q2.monto + q2.recargo - q2.monto_pagado > 0.009) >= 2 and hoy > c.vence + r.dias_gracia;
  end if;
  get diagnostics n = row_count;
  return n;
end $function$;

-- 8. Avisos ----------------------------------------------------------------------------------------------------------------------------
-- A los propietarios de la casa, no a sus inquilinos; por correo sale después, a la dirección del convenio.
create or replace function private.convenio_avisar(p_id uuid, p_clave text, p_titulo text, p_cuerpo text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; n int;
begin
  select * into c from public.convenios_pago where id = p_id;
  insert into public.convenio_avisos (convenio_id, clave, titulo, cuerpo) values (p_id, p_clave, p_titulo, p_cuerpo) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
  select distinct i.user_id, c.condominio_id, p_titulo, p_cuerpo, '/residente/convenio'
  from public.inscripciones i join auth.users a on a.id = i.user_id
  where i.condominio_id = c.condominio_id and i.unidad = c.unidad and i.rol = 'residente' and i.estado = 'activo'
    and exists (select 1 from public.contactos_unidad k where k.condominio_id = c.condominio_id and k.unidad = c.unidad and k.tipo = 'propietario' and lower(k.correo) = lower(a.email))
    and i.user_id is distinct from (select auth.uid());
end $$;
-- A quien debe decidir: el Presidente o, si es su casa, el Secretario.
create or replace function private.convenio_avisar_a_quien_resuelve(p_id uuid, p_titulo text, p_cuerpo text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; suya boolean;
begin
  select * into c from public.convenios_pago where id = p_id;
  suya := private.es_casa_del_presidente(c.condominio_id, c.unidad);
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
  select distinct i.user_id, c.condominio_id, p_titulo, p_cuerpo, case when suya then '/residente/convenio/secretario' else '/admin/cobranza/convenios/' || p_id end
  from public.inscripciones i
  where i.condominio_id = c.condominio_id and i.estado = 'activo' and i.user_id is distinct from (select auth.uid())
    and case when suya then i.secretario else i.rol = 'administrador' and i.presidente end;
end $$;
create or replace function private.convenio_auditar(p_id uuid, p_accion text, p_resumen text)
 returns void language sql security definer set search_path to ''
as $$
  insert into public.auditoria (condominio_id, user_id, entidad, entidad_id, accion, resumen)
  select condominio_id, (select auth.uid()), 'convenio', id::text, p_accion, 'Convenio de pago · casa ' || unidad || ' · ' || p_resumen from public.convenios_pago where id = p_id
$$;

-- 9. Plan y texto ----------------------------------------------------------------------------------------------------------------------
-- Primer pago: el próximo día elegido después de hoy. Montos iguales; el último absorbe los centavos. Lo repite src/lib/convenios.ts.
create or replace function private.convenio_plan(p_total numeric, p_num int, p_dia int, p_hoy date)
 returns table (numero int, vence date, monto numeric) language sql immutable set search_path to ''
as $$
  with b as (select trunc(p_total / p_num, 2) m, (date_trunc('month', p_hoy)::date + (p_dia - 1)) d),
  f as (select m, case when d > p_hoy then d else (d + interval '1 month')::date end d from b)
  select n, (f.d + make_interval(months => n - 1))::date, case when n = p_num then p_total - f.m * (p_num - 1) else f.m end from f, generate_series(1, p_num) n
$$;
create or replace function private.convenio_redactar(p_id uuid)
 returns text language plpgsql stable security definer set search_path to ''
as $$
declare c public.convenios_pago; v_condo text; v_plan text; v_max int; v_meses int;
begin
  select * into c from public.convenios_pago where id = p_id;
  select nombre into v_condo from public.condominios where id = c.condominio_id;
  select coalesce(max(convenio_meses_renovar), 12) into v_meses from public.cobranza_reglas where condominio_id = c.condominio_id;
  select string_agg('Pago ' || numero || ': ' || private.pesos(monto) || ', a más tardar el ' || private.fecha_larga(vence) || '.', e'\n' order by numero), max(numero) into v_plan, v_max from public.convenio_pagos where convenio_id = p_id;
  return 'CONVENIO DE PAGO' || e'\n' || v_condo || e'\nCasa ' || c.unidad || e'\nPropietario: ' || coalesce(c.propietario, 'sin nombre registrado') || e'\n\n' ||
    '1. Adeudo. El propietario reconoce que la casa debe ' || private.pesos(c.adeudo) || ': ' ||
      array_to_string(array_remove(array[case when c.adeudo_cuotas > 0 then private.pesos(c.adeudo_cuotas) || ' de cuotas' end, case when c.adeudo_recargos > 0 then private.pesos(c.adeudo_recargos) || ' de recargos' end,
        case when c.adeudo_fondo > 0 then private.pesos(c.adeudo_fondo) || ' de fondo de reserva' end], null), ', ') || e'.\n\n' ||
    '2. Plan de pagos. Se compromete a pagarlo así:' || e'\n' || v_plan || e'\n\n' ||
    '3. Autorización. El convenio vale cuando lo autoriza el Presidente de la Mesa Directiva, o el Secretario si es la casa del Presidente.' ||
      case when c.dia_pago is not null then ' Si se autoriza después de la primera fecha de pago, todas las fechas se recorren los meses completos que hagan falta.' else '' end || e'\n\n' ||
    '4. Servicios. Las reservaciones, los pases, la paquetería y los tags suspendidos por este adeudo se reactivan cuando se registra el primer pago.' || e'\n\n' ||
    '5. Cuotas nuevas. Las cuotas que venzan después de este convenio se pagan completas y aparte. Dejar de pagar una cuenta como atraso.' || e'\n\n' ||
    '6. Atraso. Después de cada fecha hay ' || c.dias_espera || ' días naturales para ponerse al corriente. Si pasan sin que se cubra el pago, el convenio termina por incumplimiento y los servicios se suspenden otra vez.' || e'\n\n' ||
    '7. Sin descuentos. Este convenio no perdona ninguna parte del adeudo. Mientras se cumpla, las cuotas incluidas no suman recargos nuevos.' || e'\n\n' ||
    '8. Convenio nuevo. Después de un incumplimiento solo se puede pedir un convenio más en ' || v_meses || ' meses, y primero se paga lo atrasado.' ||
    case when c.acuerdo_asamblea is not null then e'\n\n9. Plazo mayor. La Asamblea aprobó este plazo: ' || c.acuerdo_asamblea || '.' else '' end;
end $$;
create or replace function private.convenio_firma_valida(p_firma text) returns boolean language sql immutable set search_path to ''
as $$ select coalesce(p_firma ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(p_firma) between 800 and 250000, false) $$;

-- Regla 7. Nulo: puede pedirlo.
create or replace function private.convenio_impedimento(cid uuid, u text)
 returns text language plpgsql stable security definer set search_path to ''
as $$
declare meses int; n int; ult record; falta numeric;
begin
  if exists (select 1 from public.convenios_pago where condominio_id = cid and unidad = u and estado in ('solicitado','contrapropuesta','autorizado')) then return 'La casa ya tiene un convenio abierto.'; end if;
  meses := coalesce((select convenio_meses_renovar from public.cobranza_reglas where condominio_id = cid), 12);
  select count(*) into n from public.convenios_pago where condominio_id = cid and unidad = u and estado = 'incumplido' and incumplido_en > now() - make_interval(months => meses);
  if n >= 2 then return 'La casa ya usó el convenio nuevo que se permite después de un incumplimiento. Para reactivar los servicios hay que pagar el adeudo completo.'; end if;
  if n = 1 then
    select id, incumplido_en into ult from public.convenios_pago where condominio_id = cid and unidad = u and estado = 'incumplido' order by incumplido_en desc limit 1;
    if exists (select 1 from public.convenios_pago where condominio_id = cid and unidad = u and estado = 'cumplido' and creado_en > ult.incumplido_en) then
      return 'La casa ya usó el convenio nuevo que se permite después de un incumplimiento. Para reactivar los servicios hay que pagar el adeudo completo.';
    end if;
    select k.falta_limite + k.nuevas_limite into falta from private.convenio_calculo(ult.id, (ult.incumplido_en at time zone 'America/Mexico_City')::date) k;
    if falta > 0.009 then return 'Para pedir otro convenio primero se paga lo atrasado del anterior: ' || private.pesos(falta) || '.'; end if;
  end if;
  return null;
end $$;

-- Alta común: toma la foto del adeudo, arma el plan y el texto. p_calendario: [{"vence":"AAAA-MM-DD","monto":0}], solo en capturas de Administración.
create or replace function private.convenio_crear(cid uuid, u text, p_origen text, p_num int, p_dia int, p_calendario jsonb, p_acuerdo text)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare v_id uuid; r public.cobranza_reglas; v_max int; b record; s record; k record; v_impide text; v_num int := p_num;
begin
  perform pg_advisory_xact_lock(hashtextextended('convenio:' || cid || ':' || u, 0));
  if not exists (select 1 from public.unidades where condominio_id = cid and numero = u) then raise exception 'La casa no existe.'; end if;
  v_impide := private.convenio_impedimento(cid, u);
  if v_impide is not null then raise exception '%', v_impide; end if;
  select * into b from private.bloqueo_unidad(cid, u);
  if not (b.moroso or b.fondo_desde is not null) then raise exception 'La casa no tiene un adeudo que restrinja sus servicios.'; end if;
  select coalesce(sum(saldo), 0) total, coalesce(sum(saldo - recargo) filter (where tipo <> 'fondo_reserva'), 0) cuotas, coalesce(sum(recargo) filter (where tipo <> 'fondo_reserva'), 0) recargos,
    coalesce(sum(saldo) filter (where tipo = 'fondo_reserva'), 0) fondo, count(*) filter (where vence < private.hoy_mx()) vencidas into s from private.cuotas_para_convenio(cid, u);
  if p_calendario is not null then
    v_num := jsonb_array_length(p_calendario);
    if v_num < 1 or v_num > 60 then raise exception 'El calendario debe tener entre 1 y 60 pagos.'; end if;
    select sum(x.monto) suma, bool_and(x.monto > 0 and x.monto = round(x.monto, 2)) montos, min(x.vence) primero, count(distinct x.vence) distintas into k from jsonb_to_recordset(p_calendario) x(vence date, monto numeric);
    if k.primero is null or not k.montos or k.distintas <> v_num then raise exception 'Revisa el calendario: cada pago lleva una fecha distinta y un monto mayor a cero.'; end if;
    if k.primero < private.hoy_mx() then raise exception 'El primer pago pendiente no puede tener una fecha pasada.'; end if;
    if abs(k.suma - s.total) > 0.009 then raise exception 'Los pagos suman % y el adeudo es de %. Deben ser iguales.', private.pesos(k.suma), private.pesos(s.total); end if;
  elsif p_dia is null or p_dia not between 1 and 28 then raise exception 'Elige un día de pago entre 1 y 28.';
  end if;
  select * into r from public.cobranza_reglas where condominio_id = cid;
  v_max := coalesce(r.convenio_max_pagos, 8);
  if v_num is null or v_num < 1 or (p_calendario is null and v_num < 2) then raise exception 'Elige al menos 2 pagos.'; end if;
  if v_num > v_max and nullif(trim(p_acuerdo), '') is null then raise exception 'El máximo es de % pagos. Más pagos necesitan un acuerdo de Asamblea.', v_max; end if;
  if v_num > 60 or trunc(s.total / v_num, 2) <= 0 then raise exception 'Son demasiados pagos para este adeudo.'; end if;
  insert into public.convenios_pago (condominio_id, unidad, origen, adeudo, adeudo_cuotas, adeudo_recargos, adeudo_fondo, cuotas_vencidas, num_pagos, dia_pago, dias_espera, solicitado_por, acuerdo_asamblea, texto, texto_hash)
    values (cid, u, p_origen, s.total, s.cuotas, s.recargos, s.fondo, s.vencidas, v_num, case when p_calendario is null then p_dia end, coalesce(r.convenio_dias_espera, 5), (select auth.uid()), left(nullif(trim(p_acuerdo), ''), 300), '', '')
    returning id into v_id;
  insert into public.convenio_cuotas (convenio_id, cuota_id, concepto, saldo_inicial, pagado_inicial) select v_id, q.id, q.concepto, q.saldo, q.pagado from private.cuotas_para_convenio(cid, u) q;
  if p_calendario is null then insert into public.convenio_pagos select v_id, p.numero, p.vence, p.monto from private.convenio_plan(s.total, v_num, p_dia, private.hoy_mx()) p;
  else insert into public.convenio_pagos select v_id, row_number() over (order by x.vence), x.vence, x.monto from jsonb_to_recordset(p_calendario) x(vence date, monto numeric);
  end if;
  return v_id;
end $$;
create or replace function private.convenio_fijar_texto(p_id uuid)
 returns void language sql security definer set search_path to ''
as $$ update public.convenios_pago c set texto = t.x, texto_hash = encode(extensions.digest(convert_to(t.x, 'UTF8'), 'sha256'), 'hex') from (select private.convenio_redactar(p_id) x) t where c.id = p_id $$;

-- 10. Acciones -------------------------------------------------------------------------------------------------------------------------
create or replace function public.solicitar_convenio(p_condominio uuid, p_unidad text, p_num int, p_dia int, p_adeudo numeric, p_firma text, p_ip text, p_agente text)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare v_id uuid; c public.convenios_pago;
begin
  if (select auth.uid()) is null or not private.es_propietario_de_unidad(p_condominio, p_unidad) then raise exception 'Solo el propietario de la casa puede pedir el convenio.'; end if;
  if not private.convenio_firma_valida(p_firma) then raise exception 'Falta tu firma.'; end if;
  v_id := private.convenio_crear(p_condominio, p_unidad, 'residente', p_num, p_dia, null, null);
  select * into c from public.convenios_pago where id = v_id;
  -- Lo que se firma es lo que se vio: si el saldo cambió mientras tanto, se vuelve a mostrar
  if p_adeudo is null or abs(c.adeudo - p_adeudo) > 0.009 then raise exception 'Tu adeudo cambió mientras llenabas el formulario. Revisa el plan otra vez.'; end if;
  update public.convenios_pago set propietario = coalesce((select k.nombre from public.contactos_unidad k where k.condominio_id = p_condominio and k.unidad = p_unidad and k.tipo = 'propietario' and lower(k.correo) = lower(a.email) limit 1), a.email),
    correo = lower(a.email), firma = p_firma, firmado_en = now(), firma_ip = left(p_ip, 64), firma_agente = left(p_agente, 300) from auth.users a where a.id = (select auth.uid()) and convenios_pago.id = v_id;
  perform private.convenio_fijar_texto(v_id);
  perform private.convenio_auditar(v_id, 'crear', 'pedido por la casa: ' || p_num || ' pagos');
  perform private.convenio_avisar_a_quien_resuelve(v_id, 'Convenio por autorizar', 'La casa ' || p_unidad || ' pide pagar ' || private.pesos(c.adeudo) || ' en ' || p_num || ' pagos.');
  return v_id;
end $$;

create or replace function public.capturar_convenio(p_condominio uuid, p_unidad text, p_num int, p_dia int, p_calendario jsonb, p_acuerdo text, p_propietario text, p_correo text)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare v_id uuid; v_correo text := lower(nullif(trim(p_correo), ''));
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if v_correo is not null and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Revisa el correo del propietario.'; end if;
  if length(trim(coalesce(p_propietario, ''))) < 3 then raise exception 'Escribe el nombre del propietario.'; end if;
  v_id := private.convenio_crear(p_condominio, p_unidad, 'administracion', p_num, p_dia, p_calendario, p_acuerdo);
  update public.convenios_pago set propietario = left(trim(p_propietario), 150), correo = left(v_correo, 200) where id = v_id;
  perform private.convenio_fijar_texto(v_id);
  perform private.convenio_auditar(v_id, 'crear', 'capturado por Administración');
  return v_id;
end $$;

-- El papel firmado de un convenio capturado. Con él ya se puede autorizar.
create or replace function public.adjuntar_papel_convenio(p_id uuid, p_ruta text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago;
begin
  select * into c from public.convenios_pago where id = p_id for update;
  if c.id is null or not (select private.tiene_rol(c.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if c.origen <> 'administracion' or c.estado <> 'solicitado' then raise exception 'A este convenio ya no se le puede cambiar el papel firmado.'; end if;
  if p_ruta is null or p_ruta !~ ('^' || c.condominio_id || '/convenios/[0-9a-f-]{36}\.(pdf|jpg|png)$') then raise exception 'Archivo no válido.'; end if;
  update public.convenios_pago set papel_ruta = p_ruta, firmado_en = now() where id = p_id;
  perform private.convenio_auditar(p_id, 'editar', 'papel firmado adjunto');
  perform private.convenio_avisar_a_quien_resuelve(p_id, 'Convenio por autorizar', 'Administración capturó el convenio de la casa ' || c.unidad || ' por ' || private.pesos(c.adeudo) || '.');
end $$;

-- Deja el convenio autorizado: recorre las fechas si la primera ya pasó y revisa si el primer pago ya está registrado.
create or replace function private.convenio_autorizar(p_id uuid, p_user uuid, p_como text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; v_primero date; v_mover int := 0; hoy date := private.hoy_mx(); k record;
begin
  select * into c from public.convenios_pago where id = p_id;
  -- Si tardó tanto en resolverse que ya venció otra cuota, autorizarlo así lo dejaría incumplido desde el primer día
  select * into k from private.convenio_calculo(p_id, hoy);
  if k.nuevas_limite > k.avisado + 0.009 then raise exception 'Después de firmarse venció otra cuota por %. Primero hay que pagarla, o cerrar esta solicitud y hacer una nueva que la incluya.', private.pesos(k.nuevas_limite); end if;
  select vence into v_primero from public.convenio_pagos where convenio_id = p_id and numero = 1;
  if c.dia_pago is not null then
    while (v_primero + make_interval(months => v_mover))::date < hoy loop v_mover := v_mover + 1; end loop;
    -- No choca con la llave: solo cambia la fecha
    if v_mover > 0 then update public.convenio_pagos set vence = (vence + make_interval(months => v_mover))::date where convenio_id = p_id; end if;
  elsif v_primero + c.dias_espera < hoy then raise exception 'La primera fecha de pago ya pasó. Captura el convenio otra vez con fechas nuevas.';
  end if;
  update public.convenios_pago set estado = 'autorizado', autorizado_por = p_user, autorizado_como = p_como, resuelto_en = now() where id = p_id;
  select vence into v_primero from public.convenio_pagos where convenio_id = p_id and numero = 1;
  perform private.convenio_avisar(p_id, 'autorizado', 'Convenio autorizado', 'Tu convenio de la casa ' || c.unidad || ' quedó autorizado. Paga ' ||
    private.pesos((select monto from public.convenio_pagos where convenio_id = p_id and numero = 1)) || ' a más tardar el ' || private.fecha_larga(v_primero) || '. Tus servicios se reactivan cuando se registre ese pago.');
  perform private.convenio_revisar(p_id);
  perform public.fn_sincronizar_tags_unidad(c.condominio_id, c.unidad);
end $$;

create or replace function public.resolver_convenio(p_id uuid, p_decision text, p_motivo text, p_num int, p_dia int, p_revision_legal text, p_acuerdo text)
 returns text language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; r public.cobranza_reglas; v_como text; v_max int; v_revision int; v_num int;
begin
  select * into c from public.convenios_pago where id = p_id for update;
  if c.id is null or not private.ve_convenio(c.condominio_id, c.unidad) then raise exception 'Convenio no encontrado'; end if;
  v_como := private.resuelve_convenio_como(c.condominio_id, c.unidad);
  if v_como is null then
    if private.es_su_casa((select auth.uid()), c.condominio_id, c.unidad) then raise exception 'Nadie resuelve el convenio de su propia casa.'; end if;
    raise exception '%', case when private.es_casa_del_presidente(c.condominio_id, c.unidad) then 'El convenio de la casa del Presidente lo resuelve el Secretario.' else 'Solo el Presidente puede resolver un convenio.' end;
  end if;
  -- Aunque ya no aparezca en la casa: quien lo firmó no lo resuelve
  if (c.origen = 'residente' and c.solicitado_por = (select auth.uid())) or lower(c.correo) = lower((select email from auth.users where id = (select auth.uid()))) then raise exception 'Nadie resuelve el convenio de su propia casa.'; end if;
  if c.estado <> 'solicitado' then raise exception 'Este convenio ya fue resuelto.'; end if;
  select * into r from public.cobranza_reglas where condominio_id = c.condominio_id;
  v_max := coalesce(r.convenio_max_pagos, 8); v_revision := coalesce(r.convenio_cuotas_revision, 6);

  if p_decision = 'rechazar' then
    if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Escribe el motivo del rechazo.'; end if;
    update public.convenios_pago set estado = 'rechazado', motivo = left(trim(p_motivo), 500), autorizado_por = (select auth.uid()), autorizado_como = v_como, resuelto_en = now() where id = p_id;
    perform private.convenio_auditar(p_id, 'cerrar', 'rechazado');
    perform private.convenio_avisar(p_id, 'rechazado', 'Convenio no autorizado', 'No se autorizó el convenio de la casa ' || c.unidad || '. Motivo: ' || left(trim(p_motivo), 500));
    return 'rechazado';
  end if;
  if p_decision not in ('autorizar','proponer') then raise exception 'Decisión no válida'; end if;
  if c.cuotas_vencidas >= v_revision and length(trim(coalesce(p_revision_legal, ''))) < 5 then
    raise exception 'La casa tiene % cuotas vencidas. Escribe quién confirmó por la parte legal que el convenio procede y cuándo.', c.cuotas_vencidas;
  end if;
  v_num := case when p_decision = 'proponer' then p_num else c.num_pagos end;
  if v_num > v_max and coalesce(nullif(trim(p_acuerdo), ''), c.acuerdo_asamblea) is null then raise exception 'El máximo es de % pagos. Escribe el acuerdo de Asamblea que aprobó más.', v_max; end if;
  update public.convenios_pago set revision_legal = left(nullif(trim(p_revision_legal), ''), 300), acuerdo_asamblea = coalesce(left(nullif(trim(p_acuerdo), ''), 300), acuerdo_asamblea) where id = p_id;

  if p_decision = 'proponer' then
    if c.origen <> 'residente' then raise exception 'Este convenio está firmado en papel: recházalo y captúralo con el plan nuevo.'; end if;
    if p_num is null or p_num < 2 or p_num > 60 or p_dia is null or p_dia not between 1 and 28 then raise exception 'Elige cuántos pagos y qué día.'; end if;
    if p_num = c.num_pagos and p_dia = c.dia_pago then raise exception 'El plan es igual al que pidió la casa.'; end if;
    update public.convenios_pago set estado = 'contrapropuesta', prop_num_pagos = p_num, prop_dia = p_dia, prop_motivo = left(nullif(trim(p_motivo), ''), 500), autorizado_por = (select auth.uid()), autorizado_como = v_como, resuelto_en = now() where id = p_id;
    perform private.convenio_auditar(p_id, 'editar', 'se propuso otro plan: ' || p_num || ' pagos');
    perform private.convenio_avisar(p_id, 'propuesta-' || p_num || '-' || p_dia, 'Te proponen otro plan de pagos', 'Para la casa ' || c.unidad || ' se proponen ' || p_num || ' pagos, el día ' || p_dia || ' de cada mes. Si te conviene, fírmalo en Condomia.');
    return 'contrapropuesta';
  end if;
  if c.origen = 'administracion' and c.papel_ruta is null then raise exception 'Falta subir el convenio firmado por el propietario.'; end if;
  perform private.convenio_autorizar(p_id, (select auth.uid()), v_como);
  perform private.convenio_auditar(p_id, 'editar', 'autorizado por el ' || v_como);
  return 'autorizado';
end $$;

-- La casa firma el plan que le propusieron, y queda autorizado, o no lo acepta.
create or replace function public.responder_convenio(p_id uuid, p_acepta boolean, p_firma text, p_ip text, p_agente text)
 returns text language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago;
begin
  select * into c from public.convenios_pago where id = p_id for update;
  if c.id is null or not private.es_propietario_de_unidad(c.condominio_id, c.unidad) then raise exception 'Solo el propietario de la casa puede contestar.'; end if;
  if c.estado <> 'contrapropuesta' then raise exception 'Este plan ya no está por contestar.'; end if;
  if not p_acepta then
    update public.convenios_pago set estado = 'cancelado', motivo = 'La casa no aceptó el plan propuesto.' where id = p_id;
    perform private.convenio_auditar(p_id, 'cerrar', 'la casa no aceptó el plan propuesto');
    perform private.convenio_avisar_a_quien_resuelve(p_id, 'No aceptaron el plan', 'La casa ' || c.unidad || ' no aceptó el plan de ' || c.prop_num_pagos || ' pagos.');
    return 'cancelado';
  end if;
  if not private.convenio_firma_valida(p_firma) then raise exception 'Falta tu firma.'; end if;
  delete from public.convenio_pagos where convenio_id = p_id;
  insert into public.convenio_pagos select p_id, p.numero, p.vence, p.monto from private.convenio_plan(c.adeudo, c.prop_num_pagos, c.prop_dia, private.hoy_mx()) p;
  update public.convenios_pago k set num_pagos = c.prop_num_pagos, dia_pago = c.prop_dia, firma = p_firma, firmado_en = now(), firma_ip = left(p_ip, 64), firma_agente = left(p_agente, 300),
    solicitado_por = a.id, correo = lower(a.email), propietario = coalesce((select x.nombre from public.contactos_unidad x where x.condominio_id = c.condominio_id and x.unidad = c.unidad and x.tipo = 'propietario' and lower(x.correo) = lower(a.email) limit 1), k.propietario)
    from auth.users a where a.id = (select auth.uid()) and k.id = p_id;
  perform private.convenio_fijar_texto(p_id);
  -- Quien propuso el plan ya lo autorizó: la firma de la casa lo pone en marcha
  perform private.convenio_autorizar(p_id, c.autorizado_por, c.autorizado_como);
  perform private.convenio_auditar(p_id, 'editar', 'la casa firmó el plan propuesto');
  perform private.convenio_avisar_a_quien_resuelve(p_id, 'Convenio firmado', 'La casa ' || c.unidad || ' firmó el plan de ' || c.prop_num_pagos || ' pagos que propusiste.');
  return 'autorizado';
end $$;

create or replace function public.cancelar_convenio(p_id uuid, p_motivo text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; v_resuelve boolean; v_casa boolean;
begin
  select * into c from public.convenios_pago where id = p_id for update;
  if c.id is null or not private.ve_convenio(c.condominio_id, c.unidad) then raise exception 'Convenio no encontrado'; end if;
  v_resuelve := private.resuelve_convenio_como(c.condominio_id, c.unidad) is not null;
  v_casa := private.es_propietario_de_unidad(c.condominio_id, c.unidad);
  if c.estado = 'autorizado' then
    if not v_resuelve then raise exception 'Un convenio autorizado solo lo puede cancelar quien lo autoriza.'; end if;
  elsif c.estado in ('solicitado','contrapropuesta') then
    if not (v_resuelve or (v_casa and c.origen = 'residente') or (c.origen = 'administracion' and private.tiene_rol(c.condominio_id, array['administrador']::public.rol_tge[]))) then raise exception 'Sin permiso'; end if;
  else raise exception 'Este convenio ya está cerrado.';
  end if;
  if not v_casa and length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Escribe el motivo de la cancelación.'; end if;
  update public.convenios_pago set estado = 'cancelado', motivo = coalesce(left(nullif(trim(p_motivo), ''), 500), 'La casa retiró su solicitud.') where id = p_id;
  perform private.convenio_auditar(p_id, 'cerrar', 'cancelado');
  if not v_casa then perform private.convenio_avisar(p_id, 'cancelado', 'Convenio cancelado', 'Se canceló el convenio de la casa ' || c.unidad || '. Motivo: ' || left(trim(p_motivo), 500)); end if;
  perform public.fn_sincronizar_tags_unidad(c.condominio_id, c.unidad);
end $$;

-- Para un pago hecho a tiempo que se registró tarde: el convenio vuelve a estar vigente si lo registrado ya cubre lo que debía.
create or replace function public.reactivar_convenio(p_id uuid, p_motivo text)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; k record;
begin
  select * into c from public.convenios_pago where id = p_id for update;
  if c.id is null or not private.ve_convenio(c.condominio_id, c.unidad) then raise exception 'Convenio no encontrado'; end if;
  if private.resuelve_convenio_como(c.condominio_id, c.unidad) is null then raise exception 'Solo quien autoriza el convenio lo puede reactivar.'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Escribe por qué se reactiva.'; end if;
  if exists (select 1 from public.convenios_pago where condominio_id = c.condominio_id and unidad = c.unidad and estado in ('solicitado','contrapropuesta','autorizado')) then raise exception 'La casa ya tiene otro convenio abierto.'; end if;
  select * into k from private.convenio_calculo(p_id, private.hoy_mx());
  -- Uno cumplido solo se reabre si el último pago se quitó después
  if c.estado <> 'incumplido' and not (c.estado = 'cumplido' and k.avance < k.total - 0.009) then raise exception 'Este convenio no se puede reactivar.'; end if;
  if k.falta_limite + k.nuevas_limite > 0.009 then raise exception 'Todavía faltan % por registrar para ponerse al corriente.', private.pesos(k.falta_limite + k.nuevas_limite); end if;
  update public.convenios_pago set estado = 'autorizado', incumplido_en = null, cumplido_en = null, reactivado_en = now(), motivo = left(trim(p_motivo), 500) where id = p_id;
  perform private.convenio_auditar(p_id, 'reabrir', 'reactivado: ' || left(trim(p_motivo), 200));
  perform private.convenio_avisar(p_id, 'reactivado-' || to_char(now(), 'YYYYMMDDHH24MISS'), 'Convenio reactivado', 'El convenio de la casa ' || c.unidad || ' está vigente otra vez y tus servicios vuelven a estar activos.');
  perform private.convenio_revisar(p_id);
  perform public.fn_sincronizar_tags_unidad(c.condominio_id, c.unidad);
end $$;

-- 11. Seguimiento ----------------------------------------------------------------------------------------------------------------------
-- Al registrarse un pago: el primero libera y el último cierra el convenio.
create or replace function private.convenio_revisar(p_id uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; k record;
begin
  select * into c from public.convenios_pago where id = p_id and estado = 'autorizado' for update;
  if c.id is null then return; end if;
  select * into k from private.convenio_calculo(p_id, private.hoy_mx());
  -- El plan completo cierra el convenio. Un recargo puesto después de firmar queda fuera y sigue las reglas de siempre
  if k.saldo_cuotas <= 0.009 or k.avance >= k.total - 0.009 then
    update public.convenios_pago set estado = 'cumplido', cumplido_en = now(), liberado_en = coalesce(liberado_en, now()) where id = p_id;
    update public.unidades set convenio_pago = false, convenio_fondo = false where condominio_id = c.condominio_id and numero = c.unidad and (convenio_pago or convenio_fondo);
    perform private.convenio_avisar(p_id, 'cumplido', 'Convenio cumplido', 'La casa ' || c.unidad || ' terminó de pagar su convenio. Gracias por ponerte al corriente.');
    perform private.avisar_roles(c.condominio_id, array['administrador'], 'Convenio cumplido', 'La casa ' || c.unidad || ' terminó de pagar su convenio.', '/admin/cobranza/convenios/' || p_id);
  elsif c.liberado_en is null and k.liberado then
    update public.convenios_pago set liberado_en = now() where id = p_id;
    -- Desde aquí manda el convenio: la marca manual ya no hace falta y ocultaría un incumplimiento
    update public.unidades set convenio_pago = false, convenio_fondo = false where condominio_id = c.condominio_id and numero = c.unidad and (convenio_pago or convenio_fondo);
    perform private.convenio_avisar(p_id, 'liberado', 'Tus servicios están activos', 'Se registró el primer pago de tu convenio. La casa ' || c.unidad || ' ya puede reservar, generar pases y recibir paquetería.');
  end if;
end $$;
create or replace function private.convenios_por_cuota()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare v uuid;
begin
  for v in select c.id from public.convenio_cuotas cc join public.convenios_pago c on c.id = cc.convenio_id where cc.cuota_id = new.id and c.estado = 'autorizado' loop perform private.convenio_revisar(v); end loop;
  return null;
-- Un problema aquí nunca debe impedir registrar un pago: la revisión diaria lo vuelve a intentar
exception when others then raise warning 'convenios_por_cuota: %', sqlerrm; return null;
end $$;
drop trigger if exists convenios_por_cuota on public.cuotas;
create trigger convenios_por_cuota after update of estado, monto_pagado on public.cuotas for each row execute function private.convenios_por_cuota();

-- Cada mañana: recordatorios, atrasos e incumplimientos. El bloqueo no espera a esta tarea: se calcula en el momento en que se consulta.
create or replace function private.convenios_diario()
 returns int language plpgsql security definer set search_path to ''
as $$
declare c public.convenios_pago; k record; p record; hoy date := private.hoy_mx(); n int := 0; v_bloqueada boolean; x record;
begin
  for c in select v.* from public.convenios_pago v join public.condominios d on d.id = v.condominio_id where v.estado = 'autorizado' and d.estatus = 'activo' loop
    begin
      perform private.convenio_revisar(c.id);
      select * into c from public.convenios_pago where id = c.id;
      if c.estado = 'autorizado' then
        select * into k from private.convenio_calculo(c.id, hoy);
        -- Antes del primer pago solo cuenta la fecha de ese pago; una cuota nueva sin pagar lo detiene después
        if k.falta_limite + (case when c.liberado_en is null then 0 else k.nuevas_limite end) > k.avisado + 0.009 then
          if c.liberado_en is null then
            update public.convenios_pago set estado = 'cancelado', motivo = 'No se registró el primer pago a tiempo.' where id = c.id;
            perform private.convenio_avisar(c.id, 'sin-primer-pago', 'Tu convenio se canceló', 'No se registró el primer pago del convenio de la casa ' || c.unidad || '. Si todavía lo necesitas, pídelo otra vez en Condomia.');
            perform private.avisar_roles(c.condominio_id, array['administrador'], 'Convenio sin primer pago', 'Se canceló el convenio de la casa ' || c.unidad || ': no se registró el primer pago.', '/admin/cobranza/convenios/' || c.id);
          else
            update public.convenios_pago set estado = 'incumplido', incumplido_en = now(), motivo = 'Faltaron ' || private.pesos(k.falta_limite + k.nuevas_limite) || ' al terminar los días de espera.' where id = c.id;
            select b.por_morosidad or b.por_fondo into v_bloqueada from private.bloqueo_unidad(c.condominio_id, c.unidad) b;
            perform private.convenio_avisar(c.id, 'incumplido-' || to_char(hoy, 'YYYYMMDD'), case when v_bloqueada then 'Servicios suspendidos otra vez' else 'Tu convenio terminó' end, 'El convenio de la casa ' || c.unidad || ' terminó porque faltaron ' || private.pesos(k.falta_limite + k.nuevas_limite) || '. Si ya pagaste, avisa tu pago con el comprobante.');
            perform private.avisar_roles(c.condominio_id, array['administrador'], 'Convenio incumplido', 'La casa ' || c.unidad || ' no cumplió su convenio' || case when v_bloqueada then ' y volvió a quedar bloqueada.' else '.' end, '/admin/cobranza/convenios/' || c.id);
          end if;
          n := n + 1;
        else
          -- Atraso dentro de los días de espera, sin pago avisado que lo cubra
          if k.falta_vencido > k.avisado + 0.009 then
            select q.numero, q.vence into p from (select numero, vence, sum(monto) over (order by numero) acum from public.convenio_pagos where convenio_id = c.id) q where q.vence < hoy and q.acum > k.avance + 0.009 order by q.numero limit 1;
            perform private.convenio_avisar(c.id, 'atraso-' || p.numero, 'Tu pago del convenio no aparece', 'Falta ' || private.pesos(k.falta_vencido) || ' del pago que vencía el ' || private.fecha_larga(p.vence) || '. Tienes hasta el ' ||
              private.fecha_larga(p.vence + c.dias_espera) || ' para que se registre. Si no, ' || case when c.liberado_en is null then 'el convenio se cancela.' else 'se suspenden otra vez tus reservaciones, pases y paquetería.' end);
          end if;
          for x in select q.id, q.concepto, q.monto + q.recargo - q.monto_pagado saldo, case when q.tipo = 'ordinaria' then greatest(q.vence, (date_trunc('month', q.periodo) + interval '1 month - 1 day')::date) else q.vence end vence
            from public.cuotas q where q.condominio_id = c.condominio_id and q.unidad = c.unidad and q.estado in ('pendiente','vencida') and (q.tipo in ('extraordinaria','fondo_reserva') or (q.tipo = 'ordinaria' and q.periodo is not null))
              and q.monto + q.recargo - q.monto_pagado > 0.009 and not exists (select 1 from public.convenio_cuotas y where y.convenio_id = c.id and y.cuota_id = q.id) loop
            if x.vence < hoy and k.nuevas_vencido > k.avisado + 0.009 then
              perform private.convenio_avisar(c.id, 'cuota-' || x.id, 'Falta una cuota nueva', x.concepto || ': faltan ' || private.pesos(x.saldo) || '. Tu convenio pide pagar las cuotas nuevas completas. Tienes hasta el ' || private.fecha_larga(x.vence + c.dias_espera) || '. Si no se registra, el convenio no puede seguir.');
            end if;
          end loop;
          -- Recordatorio, tres días antes
          select q.numero, q.vence, least(q.monto, q.acum - k.avance) monto into p from (select numero, vence, monto, sum(monto) over (order by numero) acum from public.convenio_pagos where convenio_id = c.id) q
            where q.vence between hoy and hoy + 3 and q.acum > k.avance + 0.009 order by q.numero limit 1;
          if found and k.avisado <= 0.009 then
            perform private.convenio_avisar(c.id, 'previo-' || p.numero, 'Se acerca un pago de tu convenio', 'El ' || private.fecha_larga(p.vence) || ' vence el pago ' || p.numero || ' de ' || c.num_pagos || ' de la casa ' || c.unidad || ': ' || private.pesos(p.monto) || '.');
          end if;
        end if;
      end if;
      perform public.fn_sincronizar_tags_unidad(c.condominio_id, c.unidad);
    exception when others then raise warning 'convenios_diario %: %', c.id, sqlerrm;
    end;
  end loop;
  -- Tags de las casas cuya marca manual ya terminó
  for x in select u.condominio_id, u.numero from public.unidades u join public.cobranza_reglas r on r.condominio_id = u.condominio_id where (u.convenio_pago or u.convenio_fondo) and r.convenio_marca_hasta < hoy loop
    perform public.fn_sincronizar_tags_unidad(x.condominio_id, x.numero);
  end loop;
  return n;
end $$;

-- 12. Lectura --------------------------------------------------------------------------------------------------------------------------
create or replace function private.convenio_json(p_id uuid)
 returns jsonb language sql stable security definer set search_path to ''
as $$
  select to_jsonb(c) - 'firma_ip' - 'firma_agente' - 'autorizado_por' - 'solicitado_por' || jsonb_build_object(
    'condominio', (select nombre from public.condominios where id = c.condominio_id),
    'autoriza', (select nombre from public.perfiles where id = c.autorizado_por),
    'avance', k.avance, 'falta', greatest(c.adeudo - k.avance, 0), 'liberado', k.liberado, 'atraso', k.falta_vencido + k.nuevas_vencido, 'atraso_plan', k.falta_vencido, 'atraso_nuevas', k.nuevas_vencido,
    'bloqueada', (select b.por_morosidad or b.por_fondo from private.bloqueo_unidad(c.condominio_id, c.unidad) b), 'saldo', k.saldo_cuotas,
    'avisado', k.avisado, 'limite', case when k.falta_vencido + k.nuevas_vencido > 0.009 then k.limite end,
    'situacion', case when c.estado <> 'autorizado' then c.estado when c.liberado_en is null and k.falta_limite <= 0.009 and k.falta_vencido <= 0.009 then 'por_primer_pago' when k.falta_limite + k.nuevas_limite > k.avisado + 0.009 then 'vencido' when k.falta_vencido + k.nuevas_vencido > 0.009 then case when k.avisado >= k.falta_vencido + k.nuevas_vencido - 0.009 then 'en_revision' else 'atrasado' end
      when not k.liberado then 'por_primer_pago' else 'al_corriente' end,
    'pagos', (select jsonb_agg(jsonb_build_object('numero', q.numero, 'vence', q.vence, 'monto', q.monto, 'pagado', q.acum <= k.avance + 0.009, 'atrasado', c.estado in ('autorizado','incumplido') and q.vence < private.hoy_mx() and q.acum > k.avance + 0.009) order by q.numero)
      from (select numero, vence, monto, sum(monto) over (order by numero) acum from public.convenio_pagos where convenio_id = c.id) q),
    'pagos_hechos', (select count(*) from (select sum(monto) over (order by numero) acum from public.convenio_pagos where convenio_id = c.id) q where q.acum <= k.avance + 0.009),
    'anteriores', (select count(*) from public.convenios_pago a where a.condominio_id = c.condominio_id and a.unidad = c.unidad and a.id <> c.id and a.creado_en < c.creado_en and a.estado in ('incumplido','cumplido','autorizado')),
    'incumplidos', (select count(*) from public.convenios_pago a where a.condominio_id = c.condominio_id and a.unidad = c.unidad and a.id <> c.id and a.estado = 'incumplido'),
    'casa_del_presidente', private.es_casa_del_presidente(c.condominio_id, c.unidad),
    'hay_secretario', exists (select 1 from public.inscripciones i where i.condominio_id = c.condominio_id and i.estado = 'activo' and i.secretario),
    'resuelvo_como', private.resuelve_convenio_como(c.condominio_id, c.unidad))
  from public.convenios_pago c cross join lateral private.convenio_calculo(c.id, private.hoy_mx()) k where c.id = p_id
$$;
create or replace function public.convenio_detalle(p_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare c record;
begin
  select condominio_id, unidad into c from public.convenios_pago where id = p_id;
  if not found or not private.ve_convenio(c.condominio_id, c.unidad) then return null; end if;
  return private.convenio_json(p_id);
end $$;
create or replace function private.convenio_opciones(cid uuid, u text)
 returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object('adeudo', coalesce(sum(q.saldo), 0), 'cuotas', coalesce(sum(q.saldo - q.recargo) filter (where q.tipo <> 'fondo_reserva'), 0), 'recargos', coalesce(sum(q.recargo) filter (where q.tipo <> 'fondo_reserva'), 0),
    'fondo', coalesce(sum(q.saldo) filter (where q.tipo = 'fondo_reserva'), 0), 'num_cuotas', count(*) filter (where q.tipo <> 'fondo_reserva'), 'vencidas', count(*) filter (where q.vence < private.hoy_mx()),
    'max', coalesce((select convenio_max_pagos from public.cobranza_reglas where condominio_id = cid), 8), 'espera', coalesce((select convenio_dias_espera from public.cobranza_reglas where condominio_id = cid), 5),
    'revision', coalesce((select convenio_cuotas_revision from public.cobranza_reglas where condominio_id = cid), 6), 'mensual', coalesce((select cuota_mensual from public.unidades where condominio_id = cid and numero = u), 0),
    'hoy', private.hoy_mx(), 'marca_hasta', (select convenio_marca_hasta from public.cobranza_reglas where condominio_id = cid), 'impedimento', private.convenio_impedimento(cid, u), 'restringe', (select b.moroso or b.fondo_desde is not null from private.bloqueo_unidad(cid, u) b))
  from private.cuotas_para_convenio(cid, u) q
$$;
-- Lo que ve la casa: el propietario, su convenio y lo que puede pedir; un inquilino, solo que lo pide el propietario.
create or replace function public.mi_convenio(p_condominio uuid, p_unidad text)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_id uuid;
begin
  if not private.es_residente_de_unidad(p_condominio, p_unidad) then raise exception 'No autorizado'; end if;
  if not private.es_propietario_de_unidad(p_condominio, p_unidad) then return jsonb_build_object('propietario', false); end if;
  select id into v_id from public.convenios_pago where condominio_id = p_condominio and unidad = p_unidad order by (estado in ('solicitado','contrapropuesta','autorizado')) desc, creado_en desc limit 1;
  return jsonb_build_object('propietario', true, 'convenio', private.convenio_json(v_id), 'opciones', private.convenio_opciones(p_condominio, p_unidad));
end $$;
-- Administración ve todos; el Secretario, solo los de la casa del Presidente.
create or replace function public.convenios_lista(p_condominio uuid)
 returns setof jsonb language plpgsql stable security definer set search_path to ''
as $$
begin
  if not (private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[]) or private.es_superadmin() or private.es_secretario(p_condominio)) then raise exception 'No autorizado'; end if;
  return query select private.convenio_json(c.id) - 'firma' - 'texto' from public.convenios_pago c where c.condominio_id = p_condominio and private.ve_convenio(c.condominio_id, c.unidad) order by c.creado_en desc limit 300;
end $$;
create or replace function public.convenio_opciones_admin(p_condominio uuid, p_unidad text)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
begin
  if not (select private.tiene_rol(p_condominio, array['administrador']::public.rol_tge[])) then raise exception 'No autorizado'; end if;
  return private.convenio_opciones(p_condominio, p_unidad);
end $$;
-- Las reglas que necesita quien decide. El Secretario no puede leer cobranza_reglas.
create or replace function public.convenio_reglas(p_condominio uuid)
 returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object('max', coalesce(max(convenio_max_pagos), 8), 'espera', coalesce(max(convenio_dias_espera), 5), 'revision', coalesce(max(convenio_cuotas_revision), 6), 'renovar', coalesce(max(convenio_meses_renovar), 12), 'marca_hasta', max(convenio_marca_hasta))
  from public.cobranza_reglas where condominio_id = p_condominio and private.es_miembro(p_condominio)
$$;
-- El papel firmado lo abre quien puede ver el convenio.
create or replace function private.ve_papel_convenio(p_ruta text)
 returns boolean language sql stable security definer set search_path to ''
as $$ select exists (select 1 from public.convenios_pago c where c.papel_ruta = p_ruta and private.ve_convenio(c.condominio_id, c.unidad)) $$;
drop policy if exists evidencias_sel_convenios on storage.objects;
create policy evidencias_sel_convenios on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and (storage.foldername(name))[2] = 'convenios' and private.ve_papel_convenio(name));

-- 13. Permisos y tarea diaria ----------------------------------------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('solicitar_convenio','capturar_convenio','adjuntar_papel_convenio','resolver_convenio','responder_convenio','cancelar_convenio','reactivar_convenio','convenio_detalle','mi_convenio','convenios_lista','convenio_opciones_admin','convenio_reglas') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and (p.proname like 'convenio%' or p.proname in ('es_su_casa','es_casa_del_presidente','es_secretario','resuelve_convenio_como','ve_convenio','cuotas_para_convenio','en_convenio_abierto','ve_papel_convenio')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  -- La política del almacenamiento corre con el permiso de quien pregunta
  grant execute on function private.ve_papel_convenio(text) to authenticated;
end $$;
-- Después de finanzas-diario (12:00 UTC), que genera las cuotas y los recargos del día
select cron.schedule('convenios-diario', '5 12 * * *', 'select private.convenios_diario()');
