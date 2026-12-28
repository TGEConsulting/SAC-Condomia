-- Apartados de la Mesa Directiva (Edgar, 28/12/2026): la administración aparta un lugar para una junta sin cuota ni firma del
-- reglamento. No lleva casa, así que no crea cuota, adeudo, ingreso ni reembolso, y no cuenta en los límites de ninguna casa.
-- Los apartados de los vecinos siguen igual. Va ANTES del código; el código anterior funciona con esta migración puesta.
set local lock_timeout = '5s';

-- 0) Solo se cambia la función que se revisó; si alguien la modificó después, no se aplica nada
do $rev$
declare d text := pg_get_functiondef('private.validar_reservacion()'::regprocedure);
begin
  if md5(d) <> 'facb0a4977949cb076bc26bb0780a794' and position('mesa_directiva' in d) = 0 then
    raise exception 'private.validar_reservacion cambió desde que se preparó esta migración: hay que revisarla de nuevo.';
  end if;
end $rev$;

-- 1) Marca y motivo
alter table public.reservaciones
  add column if not exists mesa_directiva boolean not null default false,
  add column if not exists motivo text;

-- 2) Un apartado de la Mesa Directiva nunca tiene casa, cuota ni reembolso, y nunca espera depósito
alter table public.reservaciones drop constraint if exists reservaciones_mesa_sin_cobro;
alter table public.reservaciones add constraint reservaciones_mesa_sin_cobro check (
  not mesa_directiva or (estado <> 'solicitada' and unidad is null and cuota_id is null and saldo_favor_id is null and reembolso = 0 and reembolso_estado is null)
);

-- 3) Permisos: el vecino sigue creando solo su propia solicitud y no puede ponerle la marca; la marca solo la pone un administrador
alter policy reservaciones_ins on public.reservaciones with check (
  residente_id = (select auth.uid()) and (select private.es_miembro(reservaciones.condominio_id)) and estado = 'solicitada'
  and cancelacion_solicitada_en is null and not mesa_directiva
);
drop policy if exists reservaciones_ins_mesa on public.reservaciones;
create policy reservaciones_ins_mesa on public.reservaciones for insert to authenticated with check (
  mesa_directiva and residente_id = (select auth.uid()) and estado = 'aprobada'
  and (select private.tiene_rol(reservaciones.condominio_id, array['administrador']::public.rol_tge[]))
);

-- 4) Validación: la misma de antes, más la rama de la Mesa Directiva
create or replace function private.validar_reservacion()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare b record;
declare reg record;
begin
  if new.unidad is null then
    select i.unidad into new.unidad from public.inscripciones i
      where i.user_id = new.residente_id and i.condominio_id = new.condominio_id and i.rol = 'residente' and i.estado = 'activo' and i.unidad is not null limit 1;
  end if;
  -- doble toque: se ignora una solicitud idéntica de hace menos de 2 minutos
  if exists (select 1 from public.reservaciones v where v.condominio_id = new.condominio_id and v.residente_id = new.residente_id
      and v.area = new.area and v.fecha = new.fecha and v.estado <> 'cancelada' and v.mesa_directiva = new.mesa_directiva and v.creado_en > now() - interval '2 minutes') then
    return null;
  end if;
  -- Apartado de la Mesa Directiva: sin casa, sin cuota, sin reembolso, sin firma y sin los límites por casa.
  -- Queda reservado al guardarse y respeta la misma regla de todos: un solo apartado por lugar y día.
  if new.mesa_directiva then
    if not exists (select 1 from public.areas_reservables a where a.condominio_id = new.condominio_id and a.nombre = new.area) then
      raise exception 'Ese lugar ya no está en la lista.' using errcode = 'P0001';
    end if;
    if new.fecha < private.hoy_mx() then
      raise exception 'La fecha no puede ser anterior a hoy.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.reservaciones v where v.condominio_id = new.condominio_id and v.area = new.area
        and v.fecha = new.fecha and v.estado in ('solicitada', 'aprobada')) then
      raise exception 'Esa fecha ya está reservada para esta área. Elige otra fecha.' using errcode = 'P0001';
    end if;
    new.estado := 'aprobada';
    new.unidad := null;
    new.cuota_id := null;
    new.saldo_favor_id := null;
    new.reembolso := 0;
    new.reembolso_estado := null;
    new.reglamento_id := null;
    new.reglamento_titulo := null;
    new.reglamento_firma := null;
    new.reglamento_firmado_en := null;
    new.motivo := nullif(left(btrim(regexp_replace(coalesce(new.motivo, ''), '\s+', ' ', 'g')), 80), '');
    return new;
  end if;
  -- reglamento del área: sin firma de enterado no se aparta. La fecha y el documento los fija la base, no el cliente.
  select d.id, d.titulo into reg
    from public.areas_reservables a
    join public.documentos d on d.id = a.reglamento_id and d.condominio_id = a.condominio_id and d.visible_residentes
    where a.condominio_id = new.condominio_id and a.nombre = new.area;
  if found then
    new.reglamento_firma := nullif(left(btrim(regexp_replace(coalesce(new.reglamento_firma, ''), '\s+', ' ', 'g')), 120), '');
    if new.reglamento_firma is null or length(new.reglamento_firma) < 5 or position(' ' in new.reglamento_firma) = 0 then
      raise exception 'Para apartar esta área, lee su reglamento y firma de enterado con tu nombre completo.' using errcode = 'P0001';
    end if;
    new.reglamento_id := reg.id;
    new.reglamento_titulo := reg.titulo;
    new.reglamento_firmado_en := now();
  else
    new.reglamento_id := null;
    new.reglamento_titulo := null;
    new.reglamento_firma := null;
    new.reglamento_firmado_en := null;
  end if;
  if new.unidad is not null then
    select * into b from private.bloqueo_unidad(new.condominio_id, new.unidad);
    if b.por_morosidad then
      raise exception 'Las reservaciones están bloqueadas mientras la unidad tenga cuotas vencidas. Regulariza tu adeudo para reservar.' using errcode = 'P0001';
    elsif b.por_fondo then
      raise exception 'Las reservaciones están bloqueadas por adeudo del fondo de reserva. Regulariza tu pago para reservar.' using errcode = 'P0001';
    end if;
  end if;
  -- la fecha ya está reservada en esa área
  if exists (select 1 from public.reservaciones v where v.condominio_id = new.condominio_id and v.area = new.area
      and v.fecha = new.fecha and v.estado in ('solicitada', 'aprobada')) then
    raise exception 'Esa fecha ya está reservada para esta área. Elige otra fecha.' using errcode = 'P0001';
  end if;
  -- máximo una reservación por mes y dos por año por unidad
  if exists (select 1 from public.reservaciones v where v.condominio_id = new.condominio_id
      and (case when new.unidad is not null then v.unidad = new.unidad else v.residente_id = new.residente_id and not v.mesa_directiva end)
      and v.estado in ('solicitada', 'aprobada')
      and date_trunc('month', v.fecha) = date_trunc('month', new.fecha)) then
    raise exception 'Tu unidad ya tiene una reservación en ese mes. Solo se permite una por mes.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.reservaciones v where v.condominio_id = new.condominio_id
      and (case when new.unidad is not null then v.unidad = new.unidad else v.residente_id = new.residente_id and not v.mesa_directiva end)
      and v.estado in ('solicitada', 'aprobada')
      and date_trunc('year', v.fecha) = date_trunc('year', new.fecha)) >= 2 then
    raise exception 'Tu unidad ya alcanzó el máximo de dos reservaciones en el año.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

-- Para regresar (primero el código anterior): cancelar los apartados con la marca, volver a crear private.validar_reservacion como está
-- en reservaciones_reglamento_firmado.sql, quitar la política reservaciones_ins_mesa y dejar reservaciones_ins sin «and not mesa_directiva».
-- Las dos columnas y la restricción pueden quedarse.
