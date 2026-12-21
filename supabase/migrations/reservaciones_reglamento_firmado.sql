-- Reglamento por área reservable: el administrador liga un documento (de Documentos, visible para
-- residentes) a cada lugar; para apartarlo, el residente debe firmar de enterado con su nombre completo.
-- La firma, la fecha y el documento firmado quedan guardados en la reservación.

alter table public.areas_reservables
  add column if not exists reglamento_id uuid references public.documentos(id) on delete set null;

alter table public.reservaciones
  add column if not exists reglamento_id uuid references public.documentos(id) on delete set null,
  add column if not exists reglamento_titulo text,
  add column if not exists reglamento_firma text,
  add column if not exists reglamento_firmado_en timestamptz;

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
      and v.area = new.area and v.fecha = new.fecha and v.estado <> 'cancelada' and v.creado_en > now() - interval '2 minutes') then
    return null;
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
      and (case when new.unidad is not null then v.unidad = new.unidad else v.residente_id = new.residente_id end)
      and v.estado in ('solicitada', 'aprobada')
      and date_trunc('month', v.fecha) = date_trunc('month', new.fecha)) then
    raise exception 'Tu unidad ya tiene una reservación en ese mes. Solo se permite una por mes.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.reservaciones v where v.condominio_id = new.condominio_id
      and (case when new.unidad is not null then v.unidad = new.unidad else v.residente_id = new.residente_id end)
      and v.estado in ('solicitada', 'aprobada')
      and date_trunc('year', v.fecha) = date_trunc('year', new.fecha)) >= 2 then
    raise exception 'Tu unidad ya alcanzó el máximo de dos reservaciones en el año.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
