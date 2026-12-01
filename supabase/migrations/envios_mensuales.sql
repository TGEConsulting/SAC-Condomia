-- Envíos automáticos mensuales a los vecinos, cada uno con su casilla:
--   1. Día 1:  comunicado elegido por la administración, a todos.
--   2. Día 10: estado de cuenta de la unidad, solo a quien debe 2 o más cuotas ordinarias o extraordinarias.
--   3. Día 10: estado de cuenta del banco a quienes firmaron el aviso de privacidad y están al corriente.
--   4. Día 15: recordatorio a quienes aún no firman el aviso de privacidad.
-- Sustituyen a cobranza_reglas.envio_mensual (se conserva la columna, ya sin uso).

alter table public.cobranza_reglas
  add column if not exists envio_comunicado boolean not null default false,
  add column if not exists comunicado_mensual_id uuid references public.comunicados(id) on delete set null,
  add column if not exists envio_estado_cuenta boolean not null default false,
  add column if not exists envio_estado_banco boolean not null default false,
  add column if not exists envio_firma_aviso boolean not null default false,
  -- Mes (día 1) del último envío de cada uno: evita repetir si la tarea se invoca dos veces.
  add column if not exists comunicado_enviado_mes date,
  add column if not exists estado_cuenta_enviado_mes date,
  add column if not exists firma_enviado_mes date;

-- Quien ya tenía el envío mensual conserva los dos envíos del día 10.
update public.cobranza_reglas
   set envio_estado_cuenta = true, envio_estado_banco = true
 where envio_mensual and not envio_estado_cuenta and not envio_estado_banco;
