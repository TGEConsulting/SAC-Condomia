-- Avisos de pago que cubren más de una cuota: el residente marca varias y la administración reparte el pago entre ellas.

alter table public.avisos_pago add column if not exists cuotas uuid[];

create table if not exists public.avisos_pago_aplicaciones (
  id uuid primary key default gen_random_uuid(),
  aviso_id uuid not null references public.avisos_pago(id) on delete cascade,
  cuota_id uuid not null references public.cuotas(id) on delete cascade,
  folio text not null,
  monto numeric not null check (monto > 0),
  creado_en timestamptz not null default now()
);
create index if not exists avisos_pago_aplicaciones_aviso_idx on public.avisos_pago_aplicaciones (aviso_id);
create index if not exists avisos_pago_aplicaciones_cuota_idx on public.avisos_pago_aplicaciones (cuota_id);
alter table public.avisos_pago_aplicaciones enable row level security;
revoke all on public.avisos_pago_aplicaciones from anon;
revoke insert, update, delete, truncate on public.avisos_pago_aplicaciones from authenticated;
drop policy if exists avisos_pago_aplicaciones_sel on public.avisos_pago_aplicaciones;
create policy avisos_pago_aplicaciones_sel on public.avisos_pago_aplicaciones for select to authenticated using (
  exists (
    select 1 from public.avisos_pago a
    where a.id = aviso_id
      and (a.user_id = (select auth.uid())
        or (select private.tiene_rol(a.condominio_id, array['administrador','comite']::public.rol_tge[]))
        or (select private.es_superadmin()))
  )
);

-- Reparte el pago de un aviso entre varias cuotas de la unidad, de la que vence primero a la última. Un folio por cuota.
create or replace function public.resolver_aviso_pago_varias(p_aviso uuid, p_cuotas uuid[], p_monto numeric default null, p_cuenta uuid default null, p_sin_abono boolean default false, p_fecha date default null)
returns text language plpgsql security definer set search_path to '' as $function$
declare a public.avisos_pago; c record; v_total numeric; v_resto numeric; v_saldo numeric; v_aplicar numeric; v_folio text;
  v_folios text[] := '{}'; v_primera uuid; v_ultima uuid; v_ultimo_folio text; v_n int; v_msg text;
begin
  select * into a from public.avisos_pago where id = p_aviso for update;
  if not found then raise exception 'Aviso no encontrado'; end if;
  if not (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if a.estado <> 'pendiente' then raise exception 'Este aviso ya fue resuelto.'; end if;
  if p_fecha is not null and p_fecha <> a.fecha then
    if p_fecha > private.hoy_mx() then raise exception 'La fecha del pago no puede ser futura.'; end if;
    update public.avisos_pago set fecha = p_fecha where id = a.id;
    a.fecha := p_fecha;
  end if;
  v_n := coalesce(cardinality(p_cuotas), 0);
  if v_n = 0 then raise exception 'Elige las cuotas a las que se aplica el pago.'; end if;
  if (select count(distinct x) from unnest(p_cuotas) x) <> v_n then raise exception 'Hay cuotas repetidas.'; end if;
  if (select count(*) from public.cuotas q where q.id = any(p_cuotas) and q.condominio_id = a.condominio_id and q.unidad = a.unidad) <> v_n then
    raise exception 'Alguna cuota no corresponde a la unidad del aviso.';
  end if;
  v_total := round(coalesce(p_monto, a.monto), 2);
  if v_total is null or v_total <= 0 then raise exception 'Monto inválido'; end if;
  v_resto := v_total;

  for c in select q.id, q.concepto, q.estado, q.monto + q.recargo - q.monto_pagado as saldo from public.cuotas q where q.id = any(p_cuotas) order by q.vence, q.creado_en, q.id for update loop
    if c.estado = 'cancelada' then raise exception 'La cuota «%» está cancelada.', c.concepto; end if;
    if c.saldo <= 0.009 then raise exception 'La cuota «%» ya está pagada.', c.concepto; end if;
    exit when v_resto < 0.01;
    v_saldo := c.saldo;
    v_aplicar := round(least(v_resto, v_saldo), 2);
    if p_sin_abono then
      v_folio := private.registrar_pago_sin_ingreso(c.id, v_aplicar, a.fecha, a.referencia);
    else
      v_folio := private.aplicar_abono(c.id, v_aplicar, 'transferencia', a.referencia, a.fecha, p_cuenta, 'Aviso de pago del residente (varias cuotas)', (select auth.uid()));
    end if;
    insert into public.avisos_pago_aplicaciones (aviso_id, cuota_id, folio, monto) values (a.id, c.id, v_folio, v_aplicar);
    v_resto := round(v_resto - v_aplicar, 2);
    v_folios := v_folios || v_folio;
    if v_primera is null then v_primera := c.id; end if;
    v_ultima := c.id; v_ultimo_folio := v_folio;
  end loop;

  -- Lo que sobra: menos de $1 son centavos de identificación y se suman al último pago; de $1 en adelante es saldo a favor.
  if v_resto > 0 and v_resto < 1 then
    update public.abonos ab set monto = ab.monto + v_resto, nota = coalesce(ab.nota || ' · ', '') || 'Incluye $' || to_char(v_resto, 'FM990.00') || ' de centavos de identificación'
      where ab.condominio_id = a.condominio_id and ab.cuota_id = v_ultima and ab.folio = v_ultimo_folio;
    update public.cuotas cu set monto_pagado = cu.monto_pagado + v_resto where cu.id = v_ultima;
    update public.avisos_pago_aplicaciones ap set monto = ap.monto + v_resto where ap.aviso_id = a.id and ap.cuota_id = v_ultima and ap.folio = v_ultimo_folio;
    v_resto := 0;
  elsif v_resto >= 1 then
    if p_sin_abono then raise exception 'El monto excede el saldo de las cuotas elegidas: sin ingreso no se puede dejar saldo a favor.'; end if;
    insert into public.saldos_favor (condominio_id, unidad, monto, origen_folio, aviso_id, nota)
      values (a.condominio_id, a.unidad, v_resto, v_ultimo_folio, a.id, 'Excedente de la transferencia del ' || to_char(a.fecha, 'DD/MM/YYYY'));
  end if;

  update public.avisos_pago set estado = 'aprobado', cuota_id = v_primera, cuotas = p_cuotas, resuelto_por = (select auth.uid()), resuelto_en = now(),
    abono_folio = v_folios[1], aplicado_sin_abono = case when p_sin_abono then v_total else null end where id = a.id;
  v_msg := case when p_sin_abono then 'Confirmamos' else 'Registramos' end || ' tu pago de $' || to_char(v_total - v_resto, 'FM999,999,990.00') || ' en ' || cardinality(v_folios) || ' cuotas (folios ' || array_to_string(v_folios, ', ') || ').';
  if v_resto > 0 then v_msg := v_msg || ' Los $' || to_char(v_resto, 'FM999,999,990.00') || ' restantes quedaron como saldo a favor de tu unidad.'; end if;
  perform private.notificar_usuario(a.user_id, a.condominio_id, case when p_sin_abono then 'Pago confirmado' else 'Pago registrado' end, v_msg, '/residente/perfil');
  return array_to_string(v_folios, ', ');
end $function$;
revoke all on function public.resolver_aviso_pago_varias(uuid, uuid[], numeric, uuid, boolean, date) from public, anon;
grant execute on function public.resolver_aviso_pago_varias(uuid, uuid[], numeric, uuid, boolean, date) to authenticated, service_role;

-- Cancelar la resolución: si el aviso se repartió entre varias cuotas, deshace cada pago.
create or replace function public.cancelar_resolucion_aviso(p_aviso uuid)
returns text language plpgsql security definer set search_path to '' as $function$
declare a public.avisos_pago; ab record; ap record; v_quitar numeric := 0; q public.cuotas; sf record; resultado text; v_folios text[] := '{}';
begin
  select * into a from public.avisos_pago where id = p_aviso for update;
  if not found then raise exception 'Aviso no encontrado'; end if;
  if not (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if a.estado not in ('aprobado','rechazado') then raise exception 'Este aviso no está resuelto.'; end if;

  if a.estado = 'aprobado' and exists (select 1 from public.avisos_pago_aplicaciones x where x.aviso_id = a.id) then
    for sf in select * from public.saldos_favor where aviso_id = a.id loop
      if sf.aplicado > 0.009 then raise exception 'No se puede cancelar: el saldo a favor de este pago ya se aplicó a otra cuota.'; end if;
      delete from public.saldos_favor where id = sf.id;
    end loop;
    for ap in select * from public.avisos_pago_aplicaciones x where x.aviso_id = a.id order by x.creado_en, x.id loop
      perform 1 from public.cuotas where id = ap.cuota_id for update;
      v_quitar := 0;
      for ab in select * from public.abonos where condominio_id = a.condominio_id and cuota_id = ap.cuota_id and folio = ap.folio loop
        v_quitar := v_quitar + ab.monto;
        delete from public.abonos where id = ab.id;
      end loop;
      if v_quitar > 0 then
        update public.cuotas set
          monto_pagado = greatest(0, monto_pagado - v_quitar),
          estado = case when estado = 'pagada' then 'pendiente' else estado end,
          pagada_en = case when greatest(0, monto_pagado - v_quitar) < monto + recargo - 0.009 then null else pagada_en end,
          folio = case when folio = ap.folio then null else folio end
        where id = ap.cuota_id;
      end if;
      v_folios := v_folios || ap.folio;
    end loop;
    delete from public.avisos_pago_aplicaciones where aviso_id = a.id;
    resultado := 'Se cancelaron los pagos con folios ' || array_to_string(v_folios, ', ') || '.';
  elsif a.estado = 'aprobado' and a.cuota_id is not null then
    select * into q from public.cuotas where id = a.cuota_id for update;
    if a.abono_folio is not null then
      -- el excedente que quedó como saldo a favor no debe haberse usado
      for sf in select * from public.saldos_favor where aviso_id = a.id loop
        if sf.aplicado > 0.009 then raise exception 'No se puede cancelar: el saldo a favor de este pago ya se aplicó a otra cuota.'; end if;
        delete from public.saldos_favor where id = sf.id;
      end loop;
      for ab in select * from public.abonos where condominio_id = a.condominio_id and cuota_id = a.cuota_id and folio = a.abono_folio loop
        v_quitar := v_quitar + ab.monto;
        delete from public.abonos where id = ab.id;
      end loop;
      resultado := 'Se canceló el pago con folio ' || a.abono_folio || '.';
    else
      v_quitar := coalesce(a.aplicado_sin_abono, 0);
      resultado := 'Se canceló la confirmación sin abonar.';
    end if;
    if v_quitar > 0 then
      update public.cuotas set
        monto_pagado = greatest(0, monto_pagado - v_quitar),
        estado = case when estado = 'pagada' then 'pendiente' else estado end,
        pagada_en = case when greatest(0, monto_pagado - v_quitar) < monto + recargo - 0.009 then null else pagada_en end,
        folio = case when folio = a.abono_folio then null else folio end
      where id = a.cuota_id;
    end if;
  else
    resultado := 'Se canceló el rechazo.';
  end if;

  update public.avisos_pago set estado = 'pendiente', motivo = null, resuelto_por = null, resuelto_en = null, abono_folio = null, aplicado_sin_abono = null where id = a.id;
  perform private.notificar_usuario(a.user_id, a.condominio_id, 'Estamos revisando tu aviso otra vez', 'La administración canceló la resolución de tu aviso de pago y lo revisará de nuevo.', '/residente/perfil');
  return resultado;
end $function$;
