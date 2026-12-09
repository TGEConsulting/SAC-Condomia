-- Un gasto (una factura) puede dividirse en partidas, cada una con su monto, categoría, fondo y proyecto.
-- El gasto conserva su total, aprobación, comprobante y pago; los reportes por fondo, categoría y proyecto
-- leen las partidas a través de la vista gastos_desglose.

create table if not exists public.gasto_partidas (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  gasto_id uuid not null references public.gastos(id) on delete cascade,
  orden int not null default 0,
  concepto text check (concepto is null or char_length(concepto) <= 120),
  monto numeric(12,2) not null check (monto > 0),
  categoria_id uuid references public.categorias_gasto(id) on delete set null,
  fondo text check (fondo is null or fondo in ('ordinario','reserva','extraordinario')),
  proyecto_id uuid references public.proyectos(id) on delete set null,
  creado_en timestamptz not null default now()
);
create index if not exists gasto_partidas_gasto on public.gasto_partidas (gasto_id);
create index if not exists gasto_partidas_condominio on public.gasto_partidas (condominio_id);
create index if not exists gasto_partidas_categoria on public.gasto_partidas (categoria_id);
create index if not exists gasto_partidas_proyecto on public.gasto_partidas (proyecto_id);

alter table public.gasto_partidas enable row level security;
-- Se leen igual que los gastos; solo se escriben con guardar_partidas_gasto
create policy gasto_partidas_sel on public.gasto_partidas for select using (
  (select private.tiene_rol(condominio_id, array['administrador','comite','contador']::public.rol_tge[])) or (select private.es_superadmin())
);

-- Cada gasto sin dividir es un renglón; un gasto dividido aporta un renglón por partida
create or replace view public.gastos_desglose with (security_invoker = true) as
  select g.id, g.condominio_id, g.fecha, g.estado, g.pagado_en, g.cuenta_id, g.concepto, g.proveedor, g.referencia,
         g.monto, g.categoria_id, g.fondo, g.proyecto_id, false as es_partida
  from public.gastos g
  where not exists (select 1 from public.gasto_partidas p where p.gasto_id = g.id)
  union all
  select g.id, g.condominio_id, g.fecha, g.estado, g.pagado_en, g.cuenta_id,
         g.concepto || coalesce(' — ' || nullif(p.concepto, ''), ''), g.proveedor, g.referencia,
         p.monto, p.categoria_id, p.fondo, p.proyecto_id, true
  from public.gastos g join public.gasto_partidas p on p.gasto_id = g.id;

-- Guarda (reemplaza) la división de un gasto. p_partidas: [{concepto, monto, categoria_id, fondo, proyecto_id}].
-- Con un arreglo vacío quita la división. La suma de las partidas debe ser el total del gasto.
create or replace function public.guardar_partidas_gasto(p_gasto uuid, p_partidas jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare g public.gastos; x jsonb; v_monto numeric; v_cat uuid; v_fondo text; v_proy uuid; v_total numeric := 0; v_n int := 0; v_mayor numeric := 0; v_cat_mayor uuid;
begin
  select * into g from public.gastos where id = p_gasto for update;
  if not found then raise exception 'Gasto no encontrado'; end if;
  if not ((select private.es_presidente(g.condominio_id))
          or (g.estado = 'pendiente' and (select private.tiene_rol(g.condominio_id, array['administrador']::public.rol_tge[])))) then
    raise exception 'Solo el Presidente divide gastos aprobados; la administración, los pendientes';
  end if;
  if g.estado = 'rechazado' then raise exception 'El gasto está rechazado'; end if;
  if private.mes_cerrado(g.condominio_id, g.fecha) then
    raise exception 'El periodo de % está cerrado. Reábrelo para hacer cambios.', private.nombre_mes(g.fecha);
  end if;
  if jsonb_typeof(coalesce(p_partidas, '[]'::jsonb)) <> 'array' then raise exception 'Partidas inválidas'; end if;

  delete from public.gasto_partidas where gasto_id = g.id;
  if jsonb_array_length(coalesce(p_partidas, '[]'::jsonb)) = 0 then return; end if;
  if jsonb_array_length(p_partidas) < 2 then raise exception 'Para dividir un gasto se necesitan al menos dos partidas'; end if;
  if jsonb_array_length(p_partidas) > 20 then raise exception 'Máximo 20 partidas por gasto'; end if;

  for x in select * from jsonb_array_elements(p_partidas) loop
    v_n := v_n + 1;
    v_monto := round((x->>'monto')::numeric, 2);
    if v_monto is null or v_monto <= 0 then raise exception 'La partida % no tiene un monto válido', v_n; end if;
    v_cat := nullif(x->>'categoria_id', '')::uuid;
    if v_cat is not null and not exists (select 1 from public.categorias_gasto k where k.id = v_cat and k.condominio_id = g.condominio_id) then
      raise exception 'Categoría inválida en la partida %', v_n;
    end if;
    v_proy := nullif(x->>'proyecto_id', '')::uuid;
    if v_proy is not null and not exists (select 1 from public.proyectos pr where pr.id = v_proy and pr.condominio_id = g.condominio_id) then
      raise exception 'Proyecto inválido en la partida %', v_n;
    end if;
    v_fondo := nullif(x->>'fondo', '');
    if v_proy is not null then v_fondo := 'extraordinario'; end if;
    if v_fondo is not null and v_fondo not in ('ordinario','reserva','extraordinario') then raise exception 'Fondo inválido en la partida %', v_n; end if;
    insert into public.gasto_partidas (condominio_id, gasto_id, orden, concepto, monto, categoria_id, fondo, proyecto_id)
    values (g.condominio_id, g.id, v_n, left(nullif(trim(x->>'concepto'), ''), 120), v_monto, v_cat, v_fondo, v_proy);
    v_total := v_total + v_monto;
    if v_monto > v_mayor then v_mayor := v_monto; v_cat_mayor := v_cat; end if;
  end loop;

  if abs(v_total - g.monto) > 0.009 then
    raise exception 'Las partidas suman % y el gasto es de %: deben ser iguales', v_total, g.monto;
  end if;
  -- Sin categoría en el gasto, toma la de la partida mayor (para listados y la aprobación)
  if g.categoria_id is null and v_cat_mayor is not null then
    update public.gastos set categoria_id = v_cat_mayor where id = g.id;
  end if;
end $function$;
revoke all on function public.guardar_partidas_gasto(uuid, jsonb) from public, anon;
grant execute on function public.guardar_partidas_gasto(uuid, jsonb) to authenticated;

-- Reportes: leen la vista en lugar de la tabla
do $$
declare d text; n text; f text;
begin
  foreach f in array array['estado_fondos', 'reporte_movimientos', 'resumen_mensual'] loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    n := replace(d, 'from public.gastos g left join public.categorias_gasto', 'from public.gastos_desglose g left join public.categorias_gasto');
    if n = d then raise exception '% no tiene el texto esperado', f; end if;
    execute n;
  end loop;
  d := pg_get_functiondef('public.proyectos_resumen'::regproc);
  n := replace(d, 'from public.gastos g where g.proyecto_id = p.id', 'from public.gastos_desglose g where g.proyecto_id = p.id');
  if n = d then raise exception 'proyectos_resumen no tiene el texto esperado'; end if;
  execute n;
end $$;
