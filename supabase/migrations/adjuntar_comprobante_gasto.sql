-- Adjuntar o cambiar el comprobante (foto o PDF) de un gasto ya registrado.
-- La administración puede adjuntarlo si el gasto no tiene uno; cambiar uno existente solo el Presidente
-- (o la administración mientras el gasto está pendiente). Aplica también en meses cerrados: no cambia montos.

-- El cierre de periodo deja pasar una actualización que solo toca el comprobante.
do $$
declare d text;
begin
  select pg_get_functiondef('private.bloquear_periodo_cerrado'::regproc) into d;
  if position('solo el comprobante' in d) = 0 then
    if position('if TG_OP <> ''INSERT'' then cond := OLD.condominio_id;' in d) = 0 then
      raise exception 'No se encontró el texto esperado en bloquear_periodo_cerrado';
    end if;
    d := replace(d, 'if TG_OP <> ''INSERT'' then cond := OLD.condominio_id;',
      '-- solo el comprobante: adjuntar evidencia no altera el periodo
  if TG_OP = ''UPDATE'' and (to_jsonb(NEW) - ''comprobante'') = (to_jsonb(OLD) - ''comprobante'') then return NEW; end if;
  if TG_OP <> ''INSERT'' then cond := OLD.condominio_id;');
    execute d;
  end if;
end $$;

create or replace function public.adjuntar_comprobante_gasto(p_gasto uuid, p_ruta text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare g public.gastos;
begin
  select * into g from public.gastos where id = p_gasto;
  if not found then raise exception 'El gasto no existe.'; end if;
  if not (select private.tiene_rol(g.condominio_id, array['administrador'::public.rol_tge])) then
    raise exception 'No tienes permiso para adjuntar comprobantes.';
  end if;
  if p_ruta is null or position('..' in p_ruta) > 0 or p_ruta not like g.condominio_id::text || '/gastos/%' then
    raise exception 'Archivo inválido.';
  end if;
  if g.comprobante is not null and not (private.es_presidente(g.condominio_id) or g.estado = 'pendiente') then
    raise exception 'Este gasto ya tiene comprobante; solo el Presidente puede cambiarlo.';
  end if;
  update public.gastos set comprobante = p_ruta where id = p_gasto;
end $$;

revoke all on function public.adjuntar_comprobante_gasto(uuid, text) from public, anon;
grant execute on function public.adjuntar_comprobante_gasto(uuid, text) to authenticated;
