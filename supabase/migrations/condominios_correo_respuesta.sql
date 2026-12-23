-- Correo al que llegan las respuestas de los vecinos a los correos de la aplicación, por condominio.
-- Si está vacío se usan los correos de los administradores activos (ver src/lib/responder-a.ts).
alter table public.condominios add column if not exists correo_respuesta text
  check (correo_respuesta is null or correo_respuesta ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$');
