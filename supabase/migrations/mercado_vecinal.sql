-- Mercado vecinal: anuncios entre vecinos (vender, regalar, ofrecer servicios, buscar).
-- Decisiones del producto (diciembre 2026):
--   * publica cualquier residente con unidad (propietario o inquilino);
--   * el anuncio se ve de inmediato; la administración lo oculta después, con un motivo;
--   * el contacto es por WhatsApp o llamada al número que el anunciante decide mostrar;
--   * caduca a los 30 días y se renueva con un toque;
--   * hasta 3 fotos en el bucket «evidencias» ({condominio}/mercado/…);
--   * un vecino reporta una vez por anuncio; con 3 unidades distintas el anuncio pasa a «en_revision» (oculto)
--     hasta que la administración lo revise;
--   * nada de pagos dentro de la app: el trato es directo entre vecinos.

create table if not exists public.mercado_anuncios (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  unidad text not null,
  nombre text not null check (char_length(nombre) between 1 and 60),
  tipo text not null check (tipo in ('vendo', 'regalo', 'servicio', 'busco')),
  rubro text not null check (rubro in ('hogar', 'electronica', 'ropa', 'ninos', 'comida', 'servicios', 'mascotas', 'otros')),
  titulo text not null check (char_length(titulo) between 3 and 80),
  descripcion text check (char_length(descripcion) <= 1000),
  precio numeric(10, 2) check (precio >= 0 and precio < 10000000),
  whatsapp text check (whatsapp ~ '^[0-9]{10,13}$'),
  fotos text[] not null default '{}' check (cardinality(fotos) <= 3),
  -- activo: visible · vendido: cerrado por su anunciante · en_revision: oculto por reportes · oculto: oculto por la administración
  estado text not null default 'activo' check (estado in ('activo', 'vendido', 'en_revision', 'oculto')),
  motivo_moderacion text check (char_length(motivo_moderacion) <= 300),
  moderado_por uuid references auth.users(id) on delete set null,
  moderado_en timestamptz,
  vence_en timestamptz not null default now() + interval '30 days',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  -- Regalo no lleva precio
  check (tipo <> 'regalo' or precio is null)
);

create index if not exists mercado_anuncios_condominio_idx on public.mercado_anuncios (condominio_id, estado, vence_en desc);
create index if not exists mercado_anuncios_user_idx on public.mercado_anuncios (user_id);
create index if not exists mercado_anuncios_moderado_por_idx on public.mercado_anuncios (moderado_por);

create table if not exists public.mercado_reportes (
  id uuid primary key default gen_random_uuid(),
  anuncio_id uuid not null references public.mercado_anuncios(id) on delete cascade,
  condominio_id uuid not null references public.condominios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  unidad text not null,
  motivo text not null check (char_length(motivo) between 3 and 300),
  -- La administración revisó el anuncio y lo dejó visible: el reporte ya no cuenta para ocultarlo.
  descartado boolean not null default false,
  creado_en timestamptz not null default now(),
  unique (anuncio_id, user_id)
);

create index if not exists mercado_reportes_condominio_idx on public.mercado_reportes (condominio_id);
create index if not exists mercado_reportes_user_idx on public.mercado_reportes (user_id);

-- ---------------------------------------------------------------------------
-- Reglas que la base de datos hace cumplir aunque alguien escriba directo a la API.
-- ---------------------------------------------------------------------------

create or replace function private.mercado_anuncio_guardia()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare
  es_admin boolean := (select private.tiene_rol(new.condominio_id, array['administrador'::public.rol_tge]));
begin
  if tg_op = 'INSERT' then
    -- Todo anuncio nace activo, sin moderación y con 30 días de vigencia.
    new.estado := 'activo';
    new.motivo_moderacion := null;
    new.moderado_por := null;
    new.moderado_en := null;
    new.creado_en := now();
    new.vence_en := now() + interval '30 days';
    new.actualizado_en := now();
    return new;
  end if;

  -- Cambios hechos por el aviso automático de reportes (otro disparador): se respetan.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if new.condominio_id <> old.condominio_id or new.user_id <> old.user_id or new.unidad <> old.unidad or new.creado_en <> old.creado_en then
    raise exception 'No se puede cambiar el dueño del anuncio';
  end if;

  if not es_admin then
    -- El anunciante no toca la moderación ni saca su anuncio de revisión.
    if old.estado in ('en_revision', 'oculto') then
      raise exception 'Este anuncio está en revisión de la administración';
    end if;
    if new.estado not in ('activo', 'vendido') then
      raise exception 'Estado no permitido';
    end if;
    new.motivo_moderacion := old.motivo_moderacion;
    new.moderado_por := old.moderado_por;
    new.moderado_en := old.moderado_en;
    -- Renovar = como mucho 30 días desde hoy.
    if new.vence_en > now() + interval '30 days' then
      new.vence_en := now() + interval '30 days';
    end if;
  end if;

  new.actualizado_en := now();
  return new;
end
$function$;

drop trigger if exists mercado_anuncio_guardia on public.mercado_anuncios;
create trigger mercado_anuncio_guardia
  before insert or update on public.mercado_anuncios
  for each row execute function private.mercado_anuncio_guardia();

-- Con 3 unidades distintas que reportan (sin contar reportes ya descartados), el anuncio se oculta y se avisa a la administración.
create or replace function private.mercado_reporte_auto_ocultar()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  unidades int;
  a public.mercado_anuncios;
begin
  select count(distinct r.unidad) into unidades
  from public.mercado_reportes r
  where r.anuncio_id = new.anuncio_id and not r.descartado;

  if unidades >= 3 then
    update public.mercado_anuncios
      set estado = 'en_revision'
      where id = new.anuncio_id and estado = 'activo'
      returning * into a;
    if a.id is not null then
      insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
      select distinct i.user_id, a.condominio_id,
        'Anuncio del Mercado vecinal en revisión',
        format('«%s» (unidad %s) recibió %s reportes y se ocultó hasta que lo revises.', a.titulo, a.unidad, unidades),
        '/admin/mercado'
      from public.inscripciones i
      where i.condominio_id = a.condominio_id and i.rol = 'administrador' and i.estado = 'activo';
    end if;
  end if;
  return new;
end
$function$;

revoke all on function private.mercado_reporte_auto_ocultar() from public, anon, authenticated;

drop trigger if exists mercado_reporte_auto_ocultar on public.mercado_reportes;
create trigger mercado_reporte_auto_ocultar
  after insert on public.mercado_reportes
  for each row execute function private.mercado_reporte_auto_ocultar();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.mercado_anuncios enable row level security;
alter table public.mercado_reportes enable row level security;

-- Ven el anuncio: su anunciante (siempre), los vecinos y la administración (activos y vigentes), la administración (todos).
create policy mercado_anuncios_sel on public.mercado_anuncios for select to authenticated using (
  user_id = (select auth.uid())
  or (
    estado = 'activo' and vence_en > now()
    and (select private.tiene_rol(condominio_id, array['residente'::public.rol_tge, 'administrador'::public.rol_tge]))
  )
  or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
);

-- Publica un residente activo, a nombre de su propia unidad.
create policy mercado_anuncios_ins on public.mercado_anuncios for insert to authenticated with check (
  user_id = (select auth.uid())
  and (select private.es_residente_de_unidad(condominio_id, unidad))
);

-- El anunciante edita, renueva o marca vendido el suyo (el disparador limita qué cambia); la administración modera.
create policy mercado_anuncios_upd on public.mercado_anuncios for update to authenticated
  using (
    (user_id = (select auth.uid()) and (select private.es_residente_de_unidad(condominio_id, unidad)))
    or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
  )
  with check (
    (user_id = (select auth.uid()) and (select private.es_residente_de_unidad(condominio_id, unidad)))
    or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
  );

create policy mercado_anuncios_del on public.mercado_anuncios for delete to authenticated using (
  user_id = (select auth.uid())
  or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
);

-- Reporta un residente de otra unidad, sobre un anuncio que puede ver.
create policy mercado_reportes_ins on public.mercado_reportes for insert to authenticated with check (
  user_id = (select auth.uid())
  and (select private.es_residente_de_unidad(condominio_id, unidad))
  and descartado = false
  and exists (
    select 1 from public.mercado_anuncios a
    where a.id = anuncio_id and a.condominio_id = mercado_reportes.condominio_id
      and a.estado = 'activo' and a.user_id <> (select auth.uid()) and a.unidad <> mercado_reportes.unidad
  )
);

create policy mercado_reportes_sel on public.mercado_reportes for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
);

create policy mercado_reportes_upd on public.mercado_reportes for update to authenticated
  using ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])))
  with check ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));

-- Fotos: las ve quien puede ver el anuncio (la consulta pasa por la RLS de mercado_anuncios).
create policy evidencias_sel_mercado on storage.objects for select to authenticated using (
  bucket_id = 'evidencias'
  and (storage.foldername(name))[2] = 'mercado'
  and exists (select 1 from public.mercado_anuncios a where objects.name = any (a.fotos))
);
