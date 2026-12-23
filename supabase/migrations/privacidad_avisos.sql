-- Aviso del cambio del aviso de privacidad de la plataforma (/privacidad), por cuenta y por versión.
-- Una fila por persona: cuándo cerró el aviso en la aplicación y cuándo se le mandó el correo.
-- Deja constancia de que se informó; no es una aceptación ni una firma.
-- Aditiva: no toca tablas existentes. Se revierte con: drop table public.privacidad_avisos;

-- La llave foránea pide un bloqueo breve en auth.users: si está ocupada, falla en 5 s en lugar de detener los inicios de sesión.
set lock_timeout = '5s';

create table if not exists public.privacidad_avisos (
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Fecha de la versión del aviso (AAAA-MM-DD), igual a VERSION en src/lib/privacidad.ts.
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  visto_en timestamptz,
  correo_enviado_en timestamptz,
  primary key (user_id, version)
);

alter table public.privacidad_avisos enable row level security;
-- Cada persona lee solo lo suyo. Escribe únicamente el servidor (llave de servicio), después de comprobar la sesión.
revoke all on public.privacidad_avisos from anon, authenticated;
grant select on public.privacidad_avisos to authenticated;
drop policy if exists privacidad_avisos_sel on public.privacidad_avisos;
create policy privacidad_avisos_sel on public.privacidad_avisos for select to authenticated
  using (user_id = (select auth.uid()));
