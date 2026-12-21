-- Cobro del servicio SAC Condomia a cada condominio: suscripción mensual por paquete con Stripe.
-- Aditivo: no cambia nada de lo que hoy funciona. Los condominios sin suscripción siguen como están.

-- 1) Cada plan editable (lo que se ve en la landing y en Panel maestro → Planes) se liga a un paquete de módulos.
--    Así el cobro toma el precio que el superadministrador escribe en ese plan.
alter table public.planes add column if not exists clave text;
update public.planes
  set clave = translate(lower(trim(nombre)), 'áéíóú', 'aeiou')
  where clave is null
    and translate(lower(trim(nombre)), 'áéíóú', 'aeiou') in ('basico', 'esencial', 'pro', 'premium', 'empresarial');
create unique index if not exists planes_clave_uk on public.planes (clave) where clave is not null;

-- Pago anual opcional (sin IVA, como el mensual). Arranca en 10 mensualidades: el año vale 10 meses.
-- Vacío = ese plan no se ofrece por año.
alter table public.planes add column if not exists precio_anual numeric(12, 2);
update public.planes set precio_anual = precio_mensual * 10 where precio_anual is null and precio_mensual is not null;

-- 2) Estado de la suscripción de cada condominio. Solo el servidor (llave de servicio) escribe aquí,
--    con lo que Stripe confirma. El superadministrador y los administradores del condominio pueden leerla.
create table if not exists public.suscripciones (
  condominio_id uuid primary key references public.condominios (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  -- Estado tal como lo da Stripe (active, trialing, past_due, unpaid, canceled, incomplete, incomplete_expired, paused)
  estado text not null default 'sin_suscripcion',
  plan text,
  periodicidad text not null default 'mensual' check (periodicidad in ('mensual', 'anual')),
  -- Lo que se cobra en cada periodo (mes o año), IVA incluido
  monto numeric(12, 2),
  periodo_fin timestamptz,
  cancelar_al_final boolean not null default false,
  -- true cuando el condominio quedó suspendido por falta de pago (y no a mano desde el Panel maestro).
  -- Solo una suspensión por pago se levanta sola cuando Stripe confirma el cobro.
  suspendido_por_pago boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.suscripciones enable row level security;

drop policy if exists suscripciones_sel on public.suscripciones;
create policy suscripciones_sel on public.suscripciones for select to authenticated
  using ((select private.es_superadmin()) or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])));
-- Sin políticas de escritura: solo la llave de servicio (webhook y acciones del servidor) modifica la tabla.

-- 3) Prueba gratis: quien ya paga su suscripción es cliente. Al vencer su prueba, se marca «convertida» y su
--    condominio no se suspende (la app también la convierte al confirmar el pago; esto cubre el caso en que el
--    aviso de Stripe llegue tarde). Mismo comportamiento que antes para quien no paga.
create or replace function private.vencer_altas_prueba()
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare n int;
begin
  update public.altas_prueba a set estado = 'convertida'
   where a.estado = 'activa' and a.vence_en <= now()
     and exists (select 1 from public.suscripciones s
                  where s.condominio_id = a.condominio_id and s.estado in ('active', 'trialing', 'past_due'));
  with v as (
    update public.altas_prueba set estado = 'vencida'
     where estado = 'activa' and vence_en <= now()
    returning condominio_id
  )
  update public.condominios set estatus = 'suspendido'
   where id in (select condominio_id from v where condominio_id is not null) and estatus = 'activo';
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function private.vencer_altas_prueba() from public, anon, authenticated;
