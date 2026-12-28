-- Pagar una cuota con saldo a favor acepta los centavos de identificación de la casa (menos de $1 de más),
-- igual que un pago normal (registrar_abono): se suman al recibo y a lo pagado de la cuota.
create or replace function public.aplicar_saldo_favor_monto(p_cuota uuid, p_monto numeric, p_fecha date)
 returns numeric language plpgsql security definer set search_path to '' as $function$
declare c public.cuotas; saldo numeric; falta numeric; resta numeric; total numeric := 0; s record; toma numeric; a numeric; e numeric; f text; ultimo text;
begin
  select * into c from public.cuotas where id = p_cuota for update;
  if not found then raise exception 'Cuota no encontrada'; end if;
  if not (select private.tiene_rol(c.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  saldo := c.monto + c.recargo - c.monto_pagado;
  if c.estado = 'cancelada' or saldo <= 0.009 then raise exception 'La cuota no tiene saldo por pagar.'; end if;
  if p_monto > saldo + 0.009 and p_monto - saldo >= 1 then raise exception 'El monto (%) excede el saldo de la cuota (%)', p_monto, saldo; end if;
  falta := p_monto;
  resta := saldo;
  for s in select * from public.saldos_favor where condominio_id = c.condominio_id and unidad = c.unidad and monto - aplicado > 0.009 order by creado_en for update loop
    exit when falta <= 0.009;
    toma := least(s.monto - s.aplicado, falta);
    a := least(toma, resta);
    e := round(toma - a, 2);
    if a > 0.009 then
      f := private.aplicar_abono(p_cuota, a, 'otro', s.origen_folio, coalesce(p_fecha, private.hoy_mx()), null, 'Saldo a favor' || coalesce(' (excedente del folio ' || s.origen_folio || ')', ''), (select auth.uid()));
      if s.ingreso_registrado then
        update public.abonos set sin_ingreso = true where condominio_id = c.condominio_id and folio = f;
      end if;
      ultimo := f;
      resta := resta - a;
    end if;
    if e > 0 and ultimo is not null then
      update public.abonos set monto = monto + e, nota = coalesce(nota || ' · ', '') || 'Incluye $' || to_char(e, 'FM990.00') || ' de centavos de identificación'
        where condominio_id = c.condominio_id and folio = ultimo;
      update public.cuotas set monto_pagado = monto_pagado + e where id = p_cuota;
    end if;
    update public.saldos_favor set aplicado = aplicado + toma where id = s.id;
    falta := falta - toma; total := total + toma;
  end loop;
  if total + 0.009 < p_monto then raise exception 'El saldo a favor de la unidad no alcanza para ese monto.'; end if;
  return total;
end $function$;
