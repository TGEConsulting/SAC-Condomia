-- Tags en el aviso de pago: el residente puede agregar tags peatonales y vehiculares al avisar su transferencia (opcional).
-- Al confirmar el aviso, cada tipo de tag se registra como un cargo ya pagado, con su recibo («Tag peatonal (2)», igual que «Cobro de
-- tags»), y cuenta en Tags y en el fondo de reserva. Lo demás del pago se aplica a las cuotas como siempre.
-- Aditivo: sin precios capturados (el valor inicial) los residentes no ven la opción y nada cambia.
-- Cambia un fragmento de cinco funciones de producción; si alguna no está tal cual, no se aplica nada.
-- Aplicar antes de publicar el código. Se puede volver a aplicar.
-- Para apagar: dejar los precios vacíos en Administración > Tags de acceso.
set local lock_timeout = '5s';

-- 1. Precio de cada tag, por condominio ----------------------------------------------------------------------------------
alter table public.cobranza_reglas
  add column if not exists precio_tag_peatonal numeric check (precio_tag_peatonal > 0 and precio_tag_peatonal <= 100000),
  add column if not exists precio_tag_vehicular numeric check (precio_tag_vehicular > 0 and precio_tag_vehicular <= 100000);
comment on column public.cobranza_reglas.precio_tag_peatonal is 'Precio de un tag peatonal nuevo. Nulo: los residentes no pueden pedirlo al avisar un pago.';
comment on column public.cobranza_reglas.precio_tag_vehicular is 'Precio de un tag vehicular nuevo. Nulo: los residentes no pueden pedirlo al avisar un pago.';

drop trigger if exists aud_reglas_tags on public.cobranza_reglas;
create trigger aud_reglas_tags after update of precio_tag_peatonal, precio_tag_vehicular on public.cobranza_reglas
  for each row execute function private.auditar('reglas', 'precio_tag_peatonal,precio_tag_vehicular');

-- Los residentes no leen las reglas de cobranza: esta función les da solo los precios de su condominio
create or replace function public.precios_tags(p_condominio uuid)
 returns table(peatonal numeric, vehicular numeric)
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not ((select private.es_miembro(p_condominio)) or (select private.es_superadmin())) then raise exception 'Sin permiso'; end if;
  return query select r.precio_tag_peatonal, r.precio_tag_vehicular from public.cobranza_reglas r where r.condominio_id = p_condominio;
end $function$;

-- 2. Lo que pide el residente en su aviso ----------------------------------------------------------------------------------
alter table public.avisos_pago
  add column if not exists tags_peatonales smallint not null default 0 check (tags_peatonales between 0 and 10),
  add column if not exists tags_vehiculares smallint not null default 0 check (tags_vehiculares between 0 and 10),
  -- El precio del día en que avisó: un cambio posterior no altera lo que ya pagó
  add column if not exists precio_tag_peatonal numeric,
  add column if not exists precio_tag_vehicular numeric,
  -- Los cargos de tag que se crearon al confirmar el aviso
  add column if not exists tag_cuotas uuid[];

-- «1 tag peatonal y 2 tags vehiculares»; nulo si no hay
create or replace function private.tags_texto(p_peatonales int, p_vehiculares int)
 returns text language sql immutable set search_path to ''
as $function$
  select nullif(concat_ws(' y ',
    case when p_peatonales > 0 then p_peatonales || case when p_peatonales = 1 then ' tag peatonal' else ' tags peatonales' end end,
    case when p_vehiculares > 0 then p_vehiculares || case when p_vehiculares = 1 then ' tag vehicular' else ' tags vehiculares' end end), '')
$function$;

-- El precio lo pone la base, no el teléfono del residente, y el monto debe alcanzar para los tags
create or replace function private.avisos_pago_tags()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
declare p numeric; v numeric;
begin
  new.tag_cuotas := null; new.precio_tag_peatonal := null; new.precio_tag_vehicular := null;
  if new.tags_peatonales = 0 and new.tags_vehiculares = 0 then return new; end if;
  select r.precio_tag_peatonal, r.precio_tag_vehicular into p, v from public.cobranza_reglas r where r.condominio_id = new.condominio_id;
  if new.tags_peatonales > 0 then
    if p is null then raise exception 'Por ahora no puedes pedir tags peatonales en tu aviso.'; end if;
    new.precio_tag_peatonal := p;
  end if;
  if new.tags_vehiculares > 0 then
    if v is null then raise exception 'Por ahora no puedes pedir tags vehiculares en tu aviso.'; end if;
    new.precio_tag_vehicular := v;
  end if;
  if new.monto < new.tags_peatonales * coalesce(p, 0) + new.tags_vehiculares * coalesce(v, 0) - 0.009 then
    raise exception 'El monto debe incluir tus tags: al menos $%.', to_char(new.tags_peatonales * coalesce(p, 0) + new.tags_vehiculares * coalesce(v, 0), 'FM999,999,990.00');
  end if;
  return new;
end $function$;
drop trigger if exists avisos_pago_tags on public.avisos_pago;
create trigger avisos_pago_tags before insert on public.avisos_pago for each row execute function private.avisos_pago_tags();

-- 3. Confirmar un aviso con tags -------------------------------------------------------------------------------------------
-- La administración puede registrar menos tags de los pedidos (o ninguno, con resolver_aviso_pago). Cada tipo nace como cargo ya
-- pagado, así que nunca queda debiéndose, no lleva recargo y no bloquea a la casa. Devuelve los folios.
create or replace function public.resolver_aviso_pago_tags(p_aviso uuid, p_cuotas uuid[], p_peatonales int, p_vehiculares int, p_monto numeric default null,
  p_cuenta uuid default null, p_sin_abono boolean default false, p_fecha date default null)
 returns text language plpgsql security definer set search_path to ''
as $function$
declare a public.avisos_pago; t record; f date; v_id uuid; v_ids uuid[] := '{}'; v_tags numeric;
begin
  select * into a from public.avisos_pago where id = p_aviso for update;
  if not found then raise exception 'Aviso no encontrado'; end if;
  if not (select private.tiene_rol(a.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if a.estado <> 'pendiente' then raise exception 'Este aviso ya fue resuelto.'; end if;
  if coalesce(p_peatonales, -1) not between 0 and a.tags_peatonales or coalesce(p_vehiculares, -1) not between 0 and a.tags_vehiculares then
    raise exception 'No puedes registrar más tags de los que pidió el residente.';
  end if;
  if p_peatonales + p_vehiculares = 0 then raise exception 'Elige cuántos tags se registran.'; end if;
  v_tags := p_peatonales * coalesce(a.precio_tag_peatonal, 0) + p_vehiculares * coalesce(a.precio_tag_vehicular, 0);
  if round(coalesce(p_monto, a.monto), 2) < v_tags - 0.009 then
    raise exception 'El monto no alcanza para los tags ($%). Registra menos tags o corrige el monto.', to_char(v_tags, 'FM999,999,990.00');
  end if;
  f := coalesce(p_fecha, a.fecha);
  for t in select * from (values ('Tag peatonal', p_peatonales, a.precio_tag_peatonal), ('Tag vehicular', p_vehiculares, a.precio_tag_vehicular)) x(nombre, cantidad, precio) where x.cantidad > 0 loop
    insert into public.cuotas (condominio_id, unidad, concepto, monto, vence, periodo, tipo, estado)
      values (a.condominio_id, a.unidad, t.nombre || case when t.cantidad > 1 then ' (' || t.cantidad || ')' else '' end, t.cantidad * t.precio, f, date_trunc('month', f)::date, 'extraordinaria', 'pagada')
      returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  update public.avisos_pago set tag_cuotas = v_ids where id = a.id;
  return public.resolver_aviso_pago_varias(p_aviso, v_ids || coalesce(p_cuotas, '{}'::uuid[]), p_monto, p_cuenta, p_sin_abono, p_fecha);
end $function$;

revoke all on function public.precios_tags(uuid) from public, anon;
grant execute on function public.precios_tags(uuid) to authenticated, service_role;
revoke all on function public.resolver_aviso_pago_tags(uuid, uuid[], int, int, numeric, uuid, boolean, date) from public, anon;
grant execute on function public.resolver_aviso_pago_tags(uuid, uuid[], int, int, numeric, uuid, boolean, date) to authenticated, service_role;
revoke all on function private.tags_texto(int, int) from public, anon, authenticated;
revoke all on function private.avisos_pago_tags() from public, anon, authenticated;

-- 4. Funciones de producción: se cambia solo el fragmento ------------------------------------------------------------------
do $mig$
declare c record; d text; n int;
begin
  for c in select * from (values
    -- Primero los tags del aviso y después las cuotas, de la que vence antes a la última: lo pagado por un tag no se va a una cuota
    (1, 'public.resolver_aviso_pago_varias', $a$order by q.vence, q.creado_en, q.id for update loop$a$,
        $b$order by (q.id = any(coalesce(a.tag_cuotas, '{}'::uuid[]))) desc, q.vence, q.creado_en, q.id for update loop$b$),
    (2, 'public.resolver_aviso_pago_varias', $a$ || ' en ' || cardinality(v_folios) || ' cuotas (folios ' || $a$,
        $b$ || case when a.tag_cuotas is null then ' en ' || cardinality(v_folios) || ' cuotas (folios '
      else ', con ' || (select string_agg(lower(q.concepto), ' y ' order by q.concepto) from public.cuotas q where q.id = any(a.tag_cuotas)) || case when cardinality(v_folios) = 1 then ' (folio ' else ' (folios ' end end || $b$),
    -- Cancelar la resolución: los cargos de tag se quitan con su pago, para que no queden como adeudo
    (3, 'public.cancelar_resolucion_aviso', $a$  if a.estado = 'aprobado' and exists (select 1 from public.avisos_pago_aplicaciones x where x.aviso_id = a.id) then$a$,
        $b$  if a.tag_cuotas is not null then
    if exists (select 1 from public.abonos x where x.cuota_id = any(a.tag_cuotas) and not exists (select 1 from public.avisos_pago_aplicaciones y where y.aviso_id = a.id and y.cuota_id = x.cuota_id and y.folio = x.folio)) then
      raise exception 'No se puede cancelar: un tag de este aviso tiene otro pago registrado.';
    end if;
    select coalesce(array_agg(x.folio order by x.creado_en, x.folio), '{}') into v_folios from public.avisos_pago_aplicaciones x where x.aviso_id = a.id and x.cuota_id = any(a.tag_cuotas);
    delete from public.cuotas where id = any(a.tag_cuotas);
    update public.avisos_pago set tag_cuotas = null, cuotas = (select array_agg(x order by o) from unnest(a.cuotas) with ordinality u(x, o) where x <> all(a.tag_cuotas)) where id = a.id;
  end if;

  if a.estado = 'aprobado' and (a.tag_cuotas is not null or exists (select 1 from public.avisos_pago_aplicaciones x where x.aviso_id = a.id)) then$b$),
    -- Un cargo que nace pagado no es una «Nueva cuota» por pagar
    (4, 'private.cuotas_avisar', $a$  if tg_op = 'INSERT' and coalesce(new.importada, false) = false and $a$,
        $b$  if tg_op = 'INSERT' and new.estado <> 'pagada' and coalesce(new.importada, false) = false and $b$),
    -- La administración se entera de los tags desde la notificación
    (5, 'private.avisos_pago_avisar', $a$to_char(new.monto, 'FM999,999,990.00'), '/admin/cobranza/avisos'$a$,
        $b$to_char(new.monto, 'FM999,999,990.00') || coalesce(' y pide ' || private.tags_texto(new.tags_peatonales, new.tags_vehiculares), ''), '/admin/cobranza/avisos'$b$),
    -- Un pago avisado detiene el bloqueo de una casa con convenio mientras se revisa; lo que es para tags no cuenta
    (6, 'private.convenio_calculo', $a$select coalesce(sum(w.monto), 0) avisado from$a$,
        $b$select coalesce(sum(w.monto - w.tags_peatonales * coalesce(w.precio_tag_peatonal, 0) - w.tags_vehiculares * coalesce(w.precio_tag_vehicular, 0)), 0) avisado from$b$)
  ) v(orden, funcion, antes, despues) order by orden loop
    d := pg_get_functiondef(c.funcion::regproc);
    if position(c.despues in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, c.antes, ''))) / length(c.antes);
    if n <> 1 then raise exception 'avisos_pago_tags: el fragmento % aparece % veces en %', c.orden, n, c.funcion; end if;
    execute replace(d, c.antes, c.despues);
  end loop;
end $mig$;
