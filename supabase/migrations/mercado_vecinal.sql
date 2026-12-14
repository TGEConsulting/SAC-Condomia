-- Mercado vecinal: venta entre vecinos dentro de cada condominio.
-- Aditivo: no cambia nada de lo que hoy funciona. Requiere antes suscripciones_stripe.sql (usa el mismo cobro con Stripe).
--
-- Reglas de negocio (decididas por TGE, 14 dic 2026):
--   * Solo dentro de cada condominio: un vecino ve y compra a vendedores de su mismo condominio.
--   * El pago es directo entre vecinos (efectivo o transferencia). La app NO cobra ni toca el dinero de las ventas.
--   * TGE gana con una suscripción mensual que paga el vecino vendedor para poder publicar (Stripe, cuenta de TGE).
--     Precio único editable por el superadministrador (mercado_config). Vacío = «Precio por definir».
--   * El superadministrador puede marcar a un vendedor como «cortesía» (sin suscripción), por ejemplo en un piloto.
--   * El módulo «mercado» está APAGADO por defecto: solo se enciende si condominios.modulos.mercado = true.
--     (A diferencia de los otros módulos, aquí la clave ausente cuenta como apagado.)
--   * La base de datos revisa que el módulo esté encendido, no solo las pantallas.

-- =========================================================================================
-- 1) Funciones de apoyo
-- =========================================================================================

-- ¿El condominio está activo y tiene encendido el mercado?
create or replace function private.mercado_activo(cid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.condominios c
    where c.id = cid and c.estatus = 'activo' and coalesce((c.modulos ->> 'mercado')::boolean, false))
$$;

-- Residente activo del condominio (incluye residentes con marca de comité y las inscripciones antiguas con rol «comite»).
create or replace function private.mercado_es_residente(cid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones
    where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo' and rol in ('residente', 'comite'))
$$;

create or replace function private.mercado_es_admin(cid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones
    where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo' and rol = 'administrador')
$$;

-- =========================================================================================
-- 2) Precio de la suscripción para publicar (una sola fila)
-- =========================================================================================
create table if not exists public.mercado_config (
  id boolean primary key default true check (id),
  -- Precio mensual sin IVA que paga cada vecino vendedor. Vacío = «Precio por definir» (no se puede pagar todavía).
  precio_mensual numeric(12, 2) check (precio_mensual is null or precio_mensual > 0),
  nota text not null default '',
  actualizado_en timestamptz not null default now()
);
insert into public.mercado_config (id) values (true) on conflict (id) do nothing;

alter table public.mercado_config enable row level security;
drop policy if exists mercado_config_sel on public.mercado_config;
create policy mercado_config_sel on public.mercado_config for select to authenticated using (true);
drop policy if exists mercado_config_upd on public.mercado_config;
create policy mercado_config_upd on public.mercado_config for update to authenticated
  using ((select private.es_superadmin())) with check ((select private.es_superadmin()));

-- =========================================================================================
-- 3) Vendedores (un residente con solicitud aprobada por la administración)
-- =========================================================================================
create table if not exists public.mercado_vendedores (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  unidad text,
  negocio text not null check (char_length(negocio) between 2 and 80),
  descripcion text not null default '' check (char_length(descripcion) <= 500),
  horario text not null default '' check (char_length(horario) <= 120),
  -- Lo que el vendedor quiere mostrar a quien le pague por transferencia (banco, titular, CLABE). Lo ven los vecinos.
  datos_transferencia text not null default '' check (char_length(datos_transferencia) <= 300),
  acepta_efectivo boolean not null default true,
  -- solicitud → aprobado | rechazado; aprobado ↔ pausado; cualquiera → baja (la decide la administración)
  estado text not null default 'solicitud' check (estado in ('solicitud', 'aprobado', 'rechazado', 'pausado', 'baja')),
  motivo_estado text not null default '' check (char_length(motivo_estado) <= 300),
  reglas_aceptadas_en timestamptz not null,
  aprobado_por uuid references auth.users (id),
  aprobado_en timestamptz,
  -- Cortesía: publica sin pagar la suscripción. Solo el superadministrador la cambia.
  exento_suscripcion boolean not null default false,
  -- Suscripción para publicar (Stripe, cuenta de TGE). Solo el servidor (llave de servicio) escribe estas columnas.
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  suscripcion_estado text not null default 'sin_suscripcion',
  suscripcion_monto numeric(12, 2),
  periodo_fin timestamptz,
  cancelar_al_final boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (condominio_id, user_id)
);
create index if not exists mercado_vendedores_cond_idx on public.mercado_vendedores (condominio_id, estado);

-- ¿Este vendedor puede publicar ahora? Aprobado + (suscripción al corriente o cortesía) + módulo encendido.
-- past_due = Stripe sigue reintentando el cobro: conserva la publicación mientras tanto.
create or replace function private.mercado_puede_publicar(vid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.mercado_vendedores v
    where v.id = vid and v.estado = 'aprobado'
      and (v.exento_suscripcion or v.suscripcion_estado in ('active', 'trialing', 'past_due'))
      and private.mercado_activo(v.condominio_id)
      -- El vecino sigue inscrito y activo en el condominio.
      and exists (select 1 from public.inscripciones i where i.user_id = v.user_id and i.condominio_id = v.condominio_id and i.estado = 'activo'))
$$;

create or replace function private.mercado_es_mi_vendedor(vid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.mercado_vendedores v where v.id = vid and v.user_id = (select auth.uid())
    and exists (select 1 from public.inscripciones i where i.user_id = v.user_id and i.condominio_id = v.condominio_id and i.estado = 'activo'))
$$;

alter table public.mercado_vendedores enable row level security;

drop policy if exists mercado_vendedores_sel on public.mercado_vendedores;
create policy mercado_vendedores_sel on public.mercado_vendedores for select to authenticated
  using (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (
      user_id = (select auth.uid())
      or (select private.mercado_es_admin(condominio_id))
      or ((select private.mercado_es_residente(condominio_id)) and estado = 'aprobado')
    ))
  );

drop policy if exists mercado_vendedores_ins on public.mercado_vendedores;
create policy mercado_vendedores_ins on public.mercado_vendedores for insert to authenticated
  with check (
    user_id = (select auth.uid()) and estado = 'solicitud'
    and (select private.mercado_activo(condominio_id)) and (select private.mercado_es_residente(condominio_id))
  );

drop policy if exists mercado_vendedores_upd on public.mercado_vendedores;
create policy mercado_vendedores_upd on public.mercado_vendedores for update to authenticated
  using (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (user_id = (select auth.uid()) or (select private.mercado_es_admin(condominio_id))))
  )
  with check (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (user_id = (select auth.uid()) or (select private.mercado_es_admin(condominio_id))))
  );
-- Sin DELETE: la administración da de baja (estado = 'baja') y queda el historial.

-- Qué columnas puede tocar cada quien. La llave de servicio (auth.uid() nulo: webhook de Stripe) no pasa por aquí.
create or replace function private.mercado_vendedores_proteger()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  yo uuid := (select auth.uid());
  admin boolean;
  sa boolean;
begin
  if yo is null then
    new.actualizado_en := now();
    return new;
  end if;
  admin := private.mercado_es_admin(new.condominio_id);
  sa := private.es_superadmin();

  if tg_op = 'INSERT' then
    -- El residente pide ser vendedor: siempre empieza como solicitud, sin cortesía ni datos de Stripe.
    new.estado := 'solicitud';
    new.exento_suscripcion := false;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.suscripcion_estado := 'sin_suscripcion';
    new.suscripcion_monto := null;
    new.periodo_fin := null;
    new.cancelar_al_final := false;
    new.aprobado_por := null;
    new.aprobado_en := null;
    new.motivo_estado := '';
    new.unidad := (select i.unidad from public.inscripciones i
      where i.user_id = yo and i.condominio_id = new.condominio_id and i.estado = 'activo' and i.rol in ('residente', 'comite')
      order by i.creado_en limit 1);
    return new;
  end if;

  if new.condominio_id is distinct from old.condominio_id or new.user_id is distinct from old.user_id or new.unidad is distinct from old.unidad then
    raise exception 'No se puede cambiar el condominio, el vecino ni la unidad del vendedor';
  end if;
  if new.stripe_customer_id is distinct from old.stripe_customer_id or new.stripe_subscription_id is distinct from old.stripe_subscription_id
     or new.suscripcion_estado is distinct from old.suscripcion_estado or new.suscripcion_monto is distinct from old.suscripcion_monto
     or new.periodo_fin is distinct from old.periodo_fin or new.cancelar_al_final is distinct from old.cancelar_al_final then
    raise exception 'La suscripción del vendedor solo la actualiza el cobro con Stripe';
  end if;
  if new.exento_suscripcion is distinct from old.exento_suscripcion and not sa then
    raise exception 'Solo el superadministrador puede dar la cortesía de publicar sin suscripción';
  end if;
  if new.reglas_aceptadas_en is distinct from old.reglas_aceptadas_en and old.user_id <> yo then
    raise exception 'Solo el vendedor acepta las reglas del mercado';
  end if;

  if new.estado is distinct from old.estado then
    if admin or sa then
      if new.estado = 'aprobado' then
        new.aprobado_por := yo;
        new.aprobado_en := now();
      end if;
    elsif old.user_id = yo and old.estado = 'rechazado' and new.estado = 'solicitud' then
      -- El vecino puede volver a pedir tras un rechazo (con las reglas aceptadas de nuevo).
      null;
    else
      raise exception 'Solo la administración aprueba, pausa o da de baja a un vendedor';
    end if;
  elsif not (admin or sa) then
    if new.aprobado_por is distinct from old.aprobado_por or new.aprobado_en is distinct from old.aprobado_en or new.motivo_estado is distinct from old.motivo_estado then
      raise exception 'Solo la administración cambia la aprobación';
    end if;
  end if;
  new.actualizado_en := now();
  return new;
end $$;

drop trigger if exists mercado_vendedores_proteger on public.mercado_vendedores;
create trigger mercado_vendedores_proteger before insert or update on public.mercado_vendedores
  for each row execute function private.mercado_vendedores_proteger();

-- =========================================================================================
-- 4) Productos
-- =========================================================================================
create table if not exists public.mercado_productos (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios (id) on delete cascade,
  vendedor_id uuid not null references public.mercado_vendedores (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 80),
  descripcion text not null default '' check (char_length(descripcion) <= 500),
  precio numeric(10, 2) not null check (precio > 0 and precio <= 100000),
  categoria text not null default 'otro' check (categoria in ('comida', 'reposteria', 'abarrotes', 'artesania', 'servicios', 'otro')),
  -- Alimentos: ingredientes y alérgenos que el vendedor declara.
  alergenos text not null default '' check (char_length(alergenos) <= 300),
  -- Foto en el bucket «evidencias», carpeta del condominio: {condominio_id}/mercado/{archivo}
  foto_ruta text,
  disponible boolean not null default true,
  oculto_por_admin boolean not null default false,
  motivo_oculto text not null default '' check (char_length(motivo_oculto) <= 300),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists mercado_productos_vend_idx on public.mercado_productos (vendedor_id);
create index if not exists mercado_productos_cond_idx on public.mercado_productos (condominio_id);

alter table public.mercado_productos enable row level security;

drop policy if exists mercado_productos_sel on public.mercado_productos;
create policy mercado_productos_sel on public.mercado_productos for select to authenticated
  using (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (
      (select private.mercado_es_admin(condominio_id))
      or (select private.mercado_es_mi_vendedor(vendedor_id))
      or ((select private.mercado_es_residente(condominio_id)) and not oculto_por_admin and (select private.mercado_puede_publicar(vendedor_id)))
    ))
  );

drop policy if exists mercado_productos_ins on public.mercado_productos;
create policy mercado_productos_ins on public.mercado_productos for insert to authenticated
  with check ((select private.mercado_es_mi_vendedor(vendedor_id)) and (select private.mercado_puede_publicar(vendedor_id)));

drop policy if exists mercado_productos_upd on public.mercado_productos;
create policy mercado_productos_upd on public.mercado_productos for update to authenticated
  using (
    (select private.mercado_activo(condominio_id))
    and ((select private.mercado_es_mi_vendedor(vendedor_id)) or (select private.mercado_es_admin(condominio_id)))
  )
  with check (
    (select private.mercado_activo(condominio_id))
    and (((select private.mercado_es_mi_vendedor(vendedor_id)) and (select private.mercado_puede_publicar(vendedor_id)))
      or (select private.mercado_es_admin(condominio_id)))
  );

drop policy if exists mercado_productos_del on public.mercado_productos;
create policy mercado_productos_del on public.mercado_productos for delete to authenticated
  using ((select private.mercado_es_mi_vendedor(vendedor_id)));

create or replace function private.mercado_productos_proteger()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  yo uuid := (select auth.uid());
  duenio boolean;
  admin boolean;
begin
  -- El condominio del producto siempre es el del vendedor.
  new.condominio_id := (select v.condominio_id from public.mercado_vendedores v where v.id = new.vendedor_id);
  if new.condominio_id is null then raise exception 'Vendedor no encontrado'; end if;
  if yo is null then
    new.actualizado_en := now();
    return new;
  end if;
  duenio := private.mercado_es_mi_vendedor(new.vendedor_id);
  admin := private.mercado_es_admin(new.condominio_id);
  if tg_op = 'INSERT' then
    new.oculto_por_admin := false;
    new.motivo_oculto := '';
  else
    if new.vendedor_id is distinct from old.vendedor_id then raise exception 'No se puede mover un producto a otro vendedor'; end if;
    if not duenio then
      -- La administración solo modera: ocultar o mostrar, con su motivo.
      if new.nombre is distinct from old.nombre or new.descripcion is distinct from old.descripcion or new.precio is distinct from old.precio
         or new.categoria is distinct from old.categoria or new.alergenos is distinct from old.alergenos or new.foto_ruta is distinct from old.foto_ruta
         or new.disponible is distinct from old.disponible then
        raise exception 'La administración solo puede ocultar o mostrar un producto';
      end if;
    elsif not admin and (new.oculto_por_admin is distinct from old.oculto_por_admin or new.motivo_oculto is distinct from old.motivo_oculto) then
      raise exception 'Solo la administración oculta o muestra un producto';
    end if;
  end if;
  if new.foto_ruta is not null and (new.foto_ruta like '%..%' or new.foto_ruta not like new.condominio_id::text || '/mercado/%') then
    raise exception 'Foto inválida';
  end if;
  new.actualizado_en := now();
  return new;
end $$;

drop trigger if exists mercado_productos_proteger on public.mercado_productos;
create trigger mercado_productos_proteger before insert or update on public.mercado_productos
  for each row execute function private.mercado_productos_proteger();

-- Fotos de productos (bucket privado «evidencias»): las ve quien puede ver el producto.
-- La subida ya la permite la política evidencias_ins (miembro del condominio, en su carpeta).
drop policy if exists evidencias_sel_mercado on storage.objects;
create policy evidencias_sel_mercado on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and exists (select 1 from public.mercado_productos p where p.foto_ruta = objects.name));

-- =========================================================================================
-- 5) Pedidos y sus partidas. Solo se escriben con las funciones de la sección 6.
-- =========================================================================================
create table if not exists public.mercado_pedidos (
  id uuid primary key default gen_random_uuid(),
  folio bigint generated always as identity,
  condominio_id uuid not null references public.condominios (id) on delete cascade,
  vendedor_id uuid not null references public.mercado_vendedores (id) on delete cascade,
  comprador_id uuid not null references auth.users (id) on delete cascade,
  unidad_comprador text,
  entrega text not null check (entrega in ('recoger', 'domicilio')),
  hora text not null default '' check (char_length(hora) <= 60),
  forma_pago text not null check (forma_pago in ('efectivo', 'transferencia')),
  notas text not null default '' check (char_length(notas) <= 300),
  total numeric(12, 2) not null check (total >= 0),
  estado text not null default 'nuevo' check (estado in ('nuevo', 'aceptado', 'listo', 'entregado', 'cancelado')),
  -- El vendedor marca que ya le pagaron. Solo informativo: la app no mueve dinero.
  pagado boolean not null default false,
  cancelado_por text check (cancelado_por in ('comprador', 'vendedor', 'administracion')),
  motivo_cancelacion text not null default '' check (char_length(motivo_cancelacion) <= 300),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists mercado_pedidos_vend_idx on public.mercado_pedidos (vendedor_id, creado_en desc);
create index if not exists mercado_pedidos_comp_idx on public.mercado_pedidos (comprador_id, creado_en desc);
create index if not exists mercado_pedidos_cond_idx on public.mercado_pedidos (condominio_id, creado_en desc);

create table if not exists public.mercado_partidas (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.mercado_pedidos (id) on delete cascade,
  producto_id uuid references public.mercado_productos (id) on delete set null,
  -- Copia del nombre y precio al momento del pedido (el vendedor puede cambiarlos después).
  nombre text not null,
  precio numeric(10, 2) not null,
  cantidad integer not null check (cantidad between 1 and 50)
);
create index if not exists mercado_partidas_pedido_idx on public.mercado_partidas (pedido_id);

alter table public.mercado_pedidos enable row level security;
alter table public.mercado_partidas enable row level security;

drop policy if exists mercado_pedidos_sel on public.mercado_pedidos;
create policy mercado_pedidos_sel on public.mercado_pedidos for select to authenticated
  using (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (
      comprador_id = (select auth.uid())
      or (select private.mercado_es_mi_vendedor(vendedor_id))
      or (select private.mercado_es_admin(condominio_id))
    ))
  );

drop policy if exists mercado_partidas_sel on public.mercado_partidas;
create policy mercado_partidas_sel on public.mercado_partidas for select to authenticated
  using (exists (select 1 from public.mercado_pedidos p where p.id = mercado_partidas.pedido_id));
-- Sin políticas de escritura en pedidos ni partidas: todo pasa por las funciones de abajo.

-- =========================================================================================
-- 6) Funciones para pedir, cambiar el estado y marcar pagado (con avisos al celular)
-- =========================================================================================

-- Crea un pedido con un vendedor. p_partidas = [{"producto_id": "...", "cantidad": 2}, ...]
-- Toma nombre y precio de la base (no confía en lo que mande la pantalla).
create or replace function public.mercado_crear_pedido(
  p_vendedor uuid, p_partidas jsonb, p_entrega text, p_hora text, p_forma_pago text, p_notas text
) returns uuid
 language plpgsql security definer set search_path to ''
as $$
declare
  yo uuid := (select auth.uid());
  v public.mercado_vendedores%rowtype;
  mi_unidad text;
  pid uuid;
  p jsonb;
  prod public.mercado_productos%rowtype;
  cant integer;
  suma numeric(12, 2) := 0;
  n integer := 0;
begin
  if yo is null then raise exception 'Inicia sesión'; end if;
  select * into v from public.mercado_vendedores where id = p_vendedor;
  if not found or not private.mercado_puede_publicar(v.id) then raise exception 'Este vendedor no está recibiendo pedidos'; end if;
  if v.user_id = yo then raise exception 'No puedes hacerte un pedido a ti mismo'; end if;
  select i.unidad into mi_unidad from public.inscripciones i
    where i.user_id = yo and i.condominio_id = v.condominio_id and i.estado = 'activo' and i.rol in ('residente', 'comite')
    order by i.creado_en limit 1;
  if not found then raise exception 'Solo los vecinos del condominio pueden pedir'; end if;
  if p_entrega not in ('recoger', 'domicilio') then raise exception 'Elige cómo recibes el pedido'; end if;
  if p_forma_pago not in ('efectivo', 'transferencia') then raise exception 'Elige cómo pagas'; end if;
  if p_forma_pago = 'efectivo' and not v.acepta_efectivo then raise exception 'Este vendedor no acepta efectivo'; end if;
  if p_forma_pago = 'transferencia' and btrim(v.datos_transferencia) = '' then raise exception 'Este vendedor no recibe transferencias'; end if;
  if jsonb_typeof(p_partidas) <> 'array' or jsonb_array_length(p_partidas) = 0 then raise exception 'Agrega al menos un producto'; end if;
  if jsonb_array_length(p_partidas) > 30 then raise exception 'Demasiados productos en un pedido'; end if;
  -- Freno contra abusos: máximo 20 pedidos por hora por vecino.
  if (select count(*) from public.mercado_pedidos where comprador_id = yo and creado_en > now() - interval '1 hour') >= 20 then
    raise exception 'Hiciste muchos pedidos en la última hora. Intenta más tarde';
  end if;

  insert into public.mercado_pedidos (condominio_id, vendedor_id, comprador_id, unidad_comprador, entrega, hora, forma_pago, notas, total)
  values (v.condominio_id, v.id, yo, mi_unidad, p_entrega, left(coalesce(p_hora, ''), 60), p_forma_pago, left(coalesce(p_notas, ''), 300), 0)
  returning id into pid;

  for p in select value from jsonb_array_elements(p_partidas) loop
    cant := coalesce((p ->> 'cantidad')::integer, 0);
    if cant = 0 then continue; end if;
    if cant < 1 or cant > 50 then raise exception 'Cantidad inválida'; end if;
    select * into prod from public.mercado_productos where id = (p ->> 'producto_id')::uuid and vendedor_id = v.id;
    if not found or not prod.disponible or prod.oculto_por_admin then raise exception 'Un producto ya no está disponible'; end if;
    insert into public.mercado_partidas (pedido_id, producto_id, nombre, precio, cantidad) values (pid, prod.id, prod.nombre, prod.precio, cant);
    suma := suma + prod.precio * cant;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Agrega al menos un producto'; end if;
  update public.mercado_pedidos set total = suma where id = pid;

  perform private.notificar_usuario(v.user_id, v.condominio_id, 'Pedido nuevo en el Mercado vecinal',
    'Unidad ' || coalesce(mi_unidad, '?') || ' · $' || to_char(suma, 'FM999,990.00') || case when p_entrega = 'domicilio' then ' · entrega a domicilio' else ' · pasa a recoger' end,
    '/residente/mercado/vender');
  return pid;
end $$;

-- Cambia el estado de un pedido.
--   Vendedor: nuevo → aceptado → listo → entregado; o cancelado antes de entregar.
--   Comprador: solo cancelar mientras está «nuevo».
--   Administración: cancelar cualquier pedido no entregado (moderación).
create or replace function public.mercado_cambiar_estado(p_pedido uuid, p_estado text, p_motivo text default '')
 returns void
 language plpgsql security definer set search_path to ''
as $$
declare
  yo uuid := (select auth.uid());
  o public.mercado_pedidos%rowtype;
  v public.mercado_vendedores%rowtype;
  quien text;
  titulo text;
begin
  if yo is null then raise exception 'Inicia sesión'; end if;
  select * into o from public.mercado_pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if not private.mercado_activo(o.condominio_id) then raise exception 'El Mercado vecinal no está activo en este condominio'; end if;
  select * into v from public.mercado_vendedores where id = o.vendedor_id;

  if v.user_id = yo then
    quien := 'vendedor';
  elsif o.comprador_id = yo then
    quien := 'comprador';
  elsif private.mercado_es_admin(o.condominio_id) then
    quien := 'administracion';
  else
    raise exception 'No puedes cambiar este pedido';
  end if;

  if quien = 'vendedor' and not (
       (o.estado = 'nuevo' and p_estado in ('aceptado', 'cancelado'))
    or (o.estado = 'aceptado' and p_estado in ('listo', 'cancelado'))
    or (o.estado = 'listo' and p_estado in ('entregado', 'cancelado'))) then
    raise exception 'Ese cambio de estado no es posible';
  end if;
  if quien = 'comprador' and not (o.estado = 'nuevo' and p_estado = 'cancelado') then
    raise exception 'Solo puedes cancelar un pedido que el vendedor aún no acepta';
  end if;
  if quien = 'administracion' and not (o.estado in ('nuevo', 'aceptado', 'listo') and p_estado = 'cancelado') then
    raise exception 'La administración solo puede cancelar pedidos no entregados';
  end if;

  update public.mercado_pedidos set
    estado = p_estado,
    cancelado_por = case when p_estado = 'cancelado' then quien else null end,
    motivo_cancelacion = case when p_estado = 'cancelado' then left(coalesce(p_motivo, ''), 300) else '' end,
    actualizado_en = now()
  where id = o.id;

  titulo := case p_estado
    when 'aceptado' then 'Tu pedido fue aceptado'
    when 'listo' then case when o.entrega = 'domicilio' then 'Tu pedido va en camino' else 'Tu pedido está listo para recoger' end
    when 'entregado' then 'Pedido entregado'
    else 'Pedido cancelado' end;
  if quien <> 'comprador' then
    perform private.notificar_usuario(o.comprador_id, o.condominio_id, titulo, v.negocio || ' · pedido #' || o.folio, '/residente/mercado/pedidos');
  end if;
  if quien <> 'vendedor' and p_estado = 'cancelado' then
    perform private.notificar_usuario(v.user_id, o.condominio_id, 'Pedido cancelado',
      'Pedido #' || o.folio || case when quien = 'comprador' then ' · lo canceló el comprador' else ' · lo canceló la administración' end,
      '/residente/mercado/vender');
  end if;
end $$;

-- El vendedor marca si ya le pagaron (efectivo o transferencia). La app no verifica ni mueve dinero.
create or replace function public.mercado_marcar_pagado(p_pedido uuid, p_pagado boolean)
 returns void
 language plpgsql security definer set search_path to ''
as $$
declare
  o public.mercado_pedidos%rowtype;
begin
  select * into o from public.mercado_pedidos where id = p_pedido;
  if not found or not private.mercado_es_mi_vendedor(o.vendedor_id) then raise exception 'No puedes cambiar este pedido'; end if;
  if not private.mercado_activo(o.condominio_id) then raise exception 'El Mercado vecinal no está activo en este condominio'; end if;
  if o.estado = 'cancelado' then raise exception 'El pedido está cancelado'; end if;
  update public.mercado_pedidos set pagado = coalesce(p_pagado, false), actualizado_en = now() where id = o.id;
end $$;

revoke all on function public.mercado_crear_pedido(uuid, jsonb, text, text, text, text) from public, anon;
revoke all on function public.mercado_cambiar_estado(uuid, text, text) from public, anon;
revoke all on function public.mercado_marcar_pagado(uuid, boolean) from public, anon;
grant execute on function public.mercado_crear_pedido(uuid, jsonb, text, text, text, text) to authenticated;
grant execute on function public.mercado_cambiar_estado(uuid, text, text) to authenticated;
grant execute on function public.mercado_marcar_pagado(uuid, boolean) to authenticated;

-- =========================================================================================
-- 7) Reportes de vecinos (producto en mal estado, no entregado, contenido inapropiado…)
-- =========================================================================================
create table if not exists public.mercado_reportes (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios (id) on delete cascade,
  reporta_id uuid not null references auth.users (id) on delete cascade,
  vendedor_id uuid not null references public.mercado_vendedores (id) on delete cascade,
  producto_id uuid references public.mercado_productos (id) on delete set null,
  pedido_id uuid references public.mercado_pedidos (id) on delete set null,
  motivo text not null check (motivo in ('no_entregado', 'mal_estado', 'inapropiado', 'cobro', 'otro')),
  detalle text not null default '' check (char_length(detalle) <= 500),
  estado text not null default 'abierto' check (estado in ('abierto', 'atendido')),
  nota_admin text not null default '' check (char_length(nota_admin) <= 500),
  atendido_por uuid references auth.users (id),
  atendido_en timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists mercado_reportes_cond_idx on public.mercado_reportes (condominio_id, estado, creado_en desc);

alter table public.mercado_reportes enable row level security;

drop policy if exists mercado_reportes_sel on public.mercado_reportes;
create policy mercado_reportes_sel on public.mercado_reportes for select to authenticated
  using (
    (select private.es_superadmin())
    or ((select private.mercado_activo(condominio_id)) and (reporta_id = (select auth.uid()) or (select private.mercado_es_admin(condominio_id))))
  );

drop policy if exists mercado_reportes_ins on public.mercado_reportes;
create policy mercado_reportes_ins on public.mercado_reportes for insert to authenticated
  with check (
    reporta_id = (select auth.uid()) and estado = 'abierto'
    and (select private.mercado_activo(condominio_id)) and (select private.mercado_es_residente(condominio_id))
    and exists (select 1 from public.mercado_vendedores v where v.id = vendedor_id and v.condominio_id = mercado_reportes.condominio_id)
  );

drop policy if exists mercado_reportes_upd on public.mercado_reportes;
create policy mercado_reportes_upd on public.mercado_reportes for update to authenticated
  using ((select private.mercado_activo(condominio_id)) and (select private.mercado_es_admin(condominio_id)))
  with check ((select private.mercado_activo(condominio_id)) and (select private.mercado_es_admin(condominio_id)));

-- =========================================================================================
-- 8) Avisos y bitácora
-- =========================================================================================

-- Avisa a la administración de una solicitud de vendedor o un reporte, y al vecino cuando cambia su solicitud.
create or replace function private.mercado_avisar()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if tg_table_name = 'mercado_vendedores' then
    if tg_op = 'INSERT' or (new.estado = 'solicitud' and old.estado is distinct from 'solicitud') then
      perform private.avisar_roles(new.condominio_id, array['administrador'], 'Solicitud de vendedor en el Mercado vecinal',
        left(new.negocio, 60) || coalesce(' · unidad ' || new.unidad, ''), '/admin/mercado');
    elsif new.estado is distinct from old.estado and new.estado in ('aprobado', 'rechazado', 'pausado', 'baja') then
      perform private.notificar_usuario(new.user_id, new.condominio_id,
        case new.estado when 'aprobado' then 'Ya puedes vender en el Mercado vecinal'
          when 'rechazado' then 'Tu solicitud de vendedor no fue aprobada'
          when 'pausado' then 'Tu tienda del Mercado vecinal está en pausa'
          else 'Tu tienda del Mercado vecinal fue dada de baja' end,
        coalesce(nullif(new.motivo_estado, ''), left(new.negocio, 60)), '/residente/mercado/vender');
    end if;
  elsif tg_table_name = 'mercado_reportes' and tg_op = 'INSERT' then
    perform private.avisar_roles(new.condominio_id, array['administrador'], 'Reporte en el Mercado vecinal', left(new.detalle, 110), '/admin/mercado#reportes');
  end if;
  return null;
exception when others then return null;
end $$;

drop trigger if exists mercado_vendedores_avisar on public.mercado_vendedores;
create trigger mercado_vendedores_avisar after insert or update of estado on public.mercado_vendedores
  for each row execute function private.mercado_avisar();
drop trigger if exists mercado_reportes_avisar on public.mercado_reportes;
create trigger mercado_reportes_avisar after insert on public.mercado_reportes
  for each row execute function private.mercado_avisar();

-- Bitácora de lo que modera la administración (aprobar, pausar, dar de baja, cortesía, ocultar productos, atender reportes).
create or replace function private.mercado_auditar()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  resumen text;
  cambios jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null then return null; end if;
  if tg_table_name = 'mercado_vendedores' then
    if new.estado is not distinct from old.estado and new.exento_suscripcion is not distinct from old.exento_suscripcion then return null; end if;
    if new.estado is distinct from old.estado then cambios := cambios || jsonb_build_object('estado', jsonb_build_object('antes', old.estado, 'despues', new.estado)); end if;
    if new.exento_suscripcion is distinct from old.exento_suscripcion then
      cambios := cambios || jsonb_build_object('exento_suscripcion', jsonb_build_object('antes', old.exento_suscripcion, 'despues', new.exento_suscripcion));
    end if;
    resumen := 'Vendedor «' || new.negocio || '»' || coalesce(' · unidad ' || new.unidad, '');
  elsif tg_table_name = 'mercado_productos' then
    if new.oculto_por_admin is not distinct from old.oculto_por_admin then return null; end if;
    cambios := jsonb_build_object('oculto_por_admin', jsonb_build_object('antes', old.oculto_por_admin, 'despues', new.oculto_por_admin));
    resumen := 'Producto «' || new.nombre || '»' || case when new.oculto_por_admin then ' ocultado' else ' visible de nuevo' end;
  elsif tg_table_name = 'mercado_reportes' then
    if new.estado is not distinct from old.estado then return null; end if;
    cambios := jsonb_build_object('estado', jsonb_build_object('antes', old.estado, 'despues', new.estado));
    resumen := 'Reporte del mercado ' || new.estado;
  else
    return null;
  end if;
  insert into public.auditoria (condominio_id, user_id, entidad, entidad_id, accion, resumen, detalle)
  values (new.condominio_id, (select auth.uid()), 'mercado', new.id::text, 'editar', resumen, cambios);
  return null;
exception when others then return null;
end $$;

drop trigger if exists mercado_vendedores_auditar on public.mercado_vendedores;
create trigger mercado_vendedores_auditar after update on public.mercado_vendedores
  for each row execute function private.mercado_auditar();
drop trigger if exists mercado_productos_auditar on public.mercado_productos;
create trigger mercado_productos_auditar after update of oculto_por_admin on public.mercado_productos
  for each row execute function private.mercado_auditar();
drop trigger if exists mercado_reportes_auditar on public.mercado_reportes;
create trigger mercado_reportes_auditar after update of estado on public.mercado_reportes
  for each row execute function private.mercado_auditar();

-- Ningún condominio queda con el mercado encendido por esta migración: el superadministrador lo enciende
-- en Panel maestro → ficha del condominio → Módulos → Mercado vecinal (para el piloto, solo en Bosque de Ahuehuetes).
