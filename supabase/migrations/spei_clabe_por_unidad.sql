-- Pago de cuotas por SPEI con una CLABE fija por unidad (transferencias bancarias de Stripe México, «customer balance»).
-- Cada unidad tiene un cliente de Stripe en la cuenta de Stripe DEL CONDOMINIO y una CLABE virtual propia. Cuando el vecino
-- transfiere, Stripe avisa (customer_cash_balance_transaction.created), la app cobra ese saldo y lo aplica aquí a las cuotas
-- pendientes de la unidad, de la más antigua a la más nueva. Lo que sobra queda como saldo a favor.
-- Solo el servidor (llave de servicio) escribe en estas tablas.

create table if not exists public.spei_clabes (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  modo text not null check (modo in ('prueba', 'produccion')),
  stripe_customer_id text not null unique,
  clabe text,
  banco text,
  titular text,
  creado_en timestamptz not null default now(),
  unique (condominio_id, unidad, modo)
);
alter table public.spei_clabes enable row level security;
revoke all on public.spei_clabes from anon;
revoke insert, update, delete, truncate on public.spei_clabes from authenticated;
drop policy if exists spei_clabes_sel on public.spei_clabes;
create policy spei_clabes_sel on public.spei_clabes for select to authenticated using (
  (select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[]))
  or (select private.es_propietario_de_unidad(condominio_id, unidad))
  or (select private.es_superadmin())
);

create table if not exists public.spei_transferencias (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  unidad text not null,
  modo text not null check (modo in ('prueba', 'produccion')),
  stripe_txn_id text not null unique,         -- movimiento del saldo del cliente en Stripe (ccsbtxn_…): evita aplicar dos veces
  stripe_customer_id text not null,
  monto numeric not null check (monto > 0),  -- lo que transfirió el vecino
  comision numeric,                           -- lo que cobró Stripe (se conoce después de cobrar el saldo)
  ordenante text,
  referencia text,
  recibida_en timestamptz not null default now(),
  payment_intent_id text,
  estado text not null default 'recibida' check (estado in ('recibida', 'aplicada', 'revisar')),
  detalle text,
  folios text[] not null default '{}',
  saldo_favor numeric not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists spei_transferencias_unidad_idx on public.spei_transferencias (condominio_id, unidad, recibida_en desc);
alter table public.spei_transferencias enable row level security;
revoke all on public.spei_transferencias from anon;
revoke insert, update, delete, truncate on public.spei_transferencias from authenticated;
drop policy if exists spei_transferencias_sel on public.spei_transferencias;
create policy spei_transferencias_sel on public.spei_transferencias for select to authenticated using (
  (select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[]))
  or (select private.es_propietario_de_unidad(condominio_id, unidad))
  or (select private.es_superadmin())
);

-- Aplica una transferencia ya cobrada en Stripe a las cuotas pendientes de su unidad. Idempotente: si ya se aplicó, devuelve sus folios.
create or replace function public.aplicar_spei(p_txn text)
returns text language plpgsql security definer set search_path to '' as $function$
declare t public.spei_transferencias; c record; v_resto numeric; v_aplicar numeric; v_folio text; v_folios text[] := '{}';
  v_ultima uuid; v_ultimo_folio text; v_fecha date; v_ref text; v_msg text; u record;
begin
  select * into t from public.spei_transferencias where stripe_txn_id = p_txn for update;
  if not found then raise exception 'Transferencia no encontrada'; end if;
  if t.estado = 'aplicada' then return array_to_string(t.folios, ', '); end if;
  if t.payment_intent_id is null then raise exception 'La transferencia aún no se cobra en Stripe'; end if;

  v_resto := round(t.monto, 2);
  v_fecha := (t.recibida_en at time zone 'America/Mexico_City')::date;
  v_ref := 'SPEI-' || t.stripe_txn_id;

  for c in select q.id, q.monto + q.recargo - q.monto_pagado as saldo from public.cuotas q
      where q.condominio_id = t.condominio_id and q.unidad = t.unidad and q.estado not in ('pagada', 'cancelada')
        and q.monto + q.recargo - q.monto_pagado > 0.009
      order by q.vence, q.creado_en, q.id for update loop
    exit when v_resto < 0.01;
    v_aplicar := round(least(v_resto, c.saldo), 2);
    v_folio := private.aplicar_abono(c.id, v_aplicar, 'en_linea', v_ref, v_fecha, null,
      'Transferencia SPEI a la CLABE de la unidad' || coalesce(' (' || nullif(trim(t.ordenante), '') || ')', ''), null);
    v_folios := v_folios || v_folio;
    v_resto := round(v_resto - v_aplicar, 2);
    v_ultima := c.id; v_ultimo_folio := v_folio;
  end loop;

  -- Lo que sobra: menos de $1 se suma al último pago (centavos); de $1 en adelante, o si no había cuotas, queda como saldo a favor.
  if v_resto > 0 and v_resto < 1 and v_ultima is not null then
    update public.abonos ab set monto = ab.monto + v_resto, nota = coalesce(ab.nota || ' · ', '') || 'Incluye $' || to_char(v_resto, 'FM990.00') || ' de centavos'
      where ab.condominio_id = t.condominio_id and ab.cuota_id = v_ultima and ab.folio = v_ultimo_folio;
    update public.cuotas cu set monto_pagado = cu.monto_pagado + v_resto where cu.id = v_ultima;
    v_resto := 0;
  elsif v_resto > 0 then
    insert into public.saldos_favor (condominio_id, unidad, monto, origen_folio, nota)
      values (t.condominio_id, t.unidad, v_resto, v_ultimo_folio, 'Excedente de la transferencia SPEI del ' || to_char(v_fecha, 'DD/MM/YYYY'));
  end if;

  update public.spei_transferencias set estado = 'aplicada', folios = v_folios, saldo_favor = v_resto, detalle = null, actualizado_en = now()
    where id = t.id;

  v_msg := 'Recibimos tu transferencia SPEI de $' || to_char(t.monto, 'FM999,999,990.00') || '.';
  if cardinality(v_folios) > 0 then v_msg := v_msg || ' Se aplicó a tus cuotas (folios ' || array_to_string(v_folios, ', ') || ').'; end if;
  if v_resto > 0 then v_msg := v_msg || ' $' || to_char(v_resto, 'FM999,999,990.00') || ' quedaron como saldo a favor de tu unidad.'; end if;
  -- Se avisa a los propietarios de la unidad con cuenta en la app (los mismos que ven la CLABE)
  for u in select distinct i.user_id from public.inscripciones i
      join auth.users au on au.id = i.user_id
      join public.contactos_unidad cu on cu.condominio_id = i.condominio_id and cu.unidad = i.unidad and cu.tipo = 'propietario' and lower(cu.correo) = lower(au.email)
      where i.condominio_id = t.condominio_id and i.unidad = t.unidad and i.rol = 'residente' and i.estado = 'activo' loop
    perform private.notificar_usuario(u.user_id, t.condominio_id, 'Pago SPEI recibido', v_msg, '/residente/spei');
  end loop;
  return array_to_string(v_folios, ', ');
end $function$;
revoke all on function public.aplicar_spei(text) from public, anon, authenticated;
grant execute on function public.aplicar_spei(text) to service_role;
