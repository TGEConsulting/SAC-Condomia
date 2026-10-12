# SAC Condomia (aplicación)

Plataforma web y móvil (PWA) multi-condominio para administradoras y condominios en México. Next.js 16 + Supabase, publicada en Vercel. Idioma de la interfaz: español de México.

- Producción: https://tge-comunidad.vercel.app
- Documentación del proyecto, en `docs/`: `GUIA_DE_USO.md`, `GUIA_ADMINISTRACION.md`, `SEGURIDAD_Y_RESPALDOS.md`, `REVISION_LEGAL.md`, `PRUEBAS.md`, `PENDIENTES.md`.
- Diseño de referencia: el paquete de diseño (`design_handoff_tge_comunidad`: README y prototipos HTML) se conserva fuera de este repositorio por su tamaño.

> **Next.js 16 no es el que quizá recuerdes.** Lee `node_modules/next/dist/docs/` antes de cambiar convenciones (por ejemplo, `middleware` ahora es `proxy`, y los `params` y `searchParams` son promesas).

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # completar con los valores de abajo
npm run dev                  # http://localhost:3000
npm run build && npm start   # prueba de producción local
npx tsc --noEmit && npx eslint src
```

En Windows, si PowerShell bloquea `npx`, usa `npx.cmd`.

## Variables de entorno

| Variable | Dónde | Secreta | Para qué |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | local y Vercel | No | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | local y Vercel | No (pública por diseño) | Llave pública de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo Vercel | **Sí** | Pagos (webhook) y retención de datos; salta el RLS |
| `MP_ACCESS_TOKEN` | Solo Vercel | **Sí** | Mercado Pago (Checkout Pro) |
| `MP_WEBHOOK_SECRET` | Solo Vercel | **Sí** | Firma de los avisos de Mercado Pago (recomendada) |
| `STRIPE_SECRET_KEY` | Solo Vercel | **Sí** | Stripe (pago en línea) |
| `STRIPE_WEBHOOK_SECRET` | Solo Vercel | **Sí** | Firma de los avisos de Stripe |
| `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET` | Solo Vercel | **Sí** | PayPal (pago en línea); `PAYPAL_ENV=live` en producción |
| `RESEND_API_KEY`, `RESEND_FROM` | Solo Vercel | **Sí** | Correos de cobranza |
| `CRON_SECRET` | Solo Vercel | **Sí** | Autoriza la tarea diaria de retención de datos |

Sin las llaves opcionales la aplicación funciona; el pago en línea, el envío de correos y la retención automática quedan apagados.

## Estructura

```
src/
  proxy.ts                  Sesión de Supabase y rutas públicas (todo lo demás exige login)
  lib/
    contexto.ts             Sesión + inscripción activa + rol permitido (contextoRol)
    supabase/               Clientes: navegador, servidor y admin (llave de servicio)
    mercadopago.ts, envio.ts, fotos.ts, fechas.ts
  app/
    (publico)/              Landing, aviso de privacidad, términos
    login, registro, recuperar, invitacion, seleccionar-condominio
    admin/ residente/ vigilante/ comite/ proveedor/ maestro/   Una carpeta por rol
    api/mercadopago/webhook, api/cron/retencion
docs/                       Guías, pendientes, seguridad y revisión legal
supabase/                   (por agregar) esquema de la base como código
```

## Cómo funciona el acceso

- Una **cuenta** por persona. Cada acceso es una **inscripción** (cuenta + condominio + rol + unidad), con estado `invitado`, `activo` o `revocado`.
- Las cuentas se crean con un **código de invitación** de un solo uso (7 días). El alta con código ocurre en un trigger de la base (`private.nuevo_usuario`).
- El condominio activo de la sesión se guarda en la cookie `inscripcion_activa`, que solo se escribe en una **ruta** (`/seleccionar-condominio/elegir`) o una **acción**, nunca al dibujar una página.
- Cada página llama a `contextoRol([...roles])`, que valida sesión, inscripción activa, condominio no suspendido y rol; si no corresponde, redirige.
- La seguridad real está en la base: **todas las tablas tienen RLS** filtrando por `condominio_id`. Las funciones auxiliares están en el esquema `private` (no expuesto por la API).

## Base de datos (Supabase)

Proyecto `pqwrcvhavonrjhjapiil`, región us-west-1. Tablas principales: `unidades`, `cuentas`, `traspasos`, `abonos`, `morosidad_historica`, `categorias_gasto`, `presupuestos`, `ingresos_varios`, `condominios`, `perfiles`, `inscripciones`, `invitaciones`, `visitas`, `paquetes`, `incidencias`, `comunicados`, `comunicado_lecturas`, `encuestas`, `encuesta_votos`, `reservaciones`, `cuotas`, `pagos`, `gastos`, `rondas`, `alertas_sos`, `tickets`, `cobranza_reglas`, `cobranza_recordatorios`, `planes`, `solicitudes_demo`, `politica_retencion`. Archivos en el bucket privado `evidencias`.

Las migraciones se aplicaron con el asistente y viven en el historial de Supabase. **Pendiente:** exportar el esquema al repositorio (`npx supabase db dump --schema public -f supabase/schema.sql --db-url "<cadena>"`).

Funciones públicas relevantes: `aceptar_invitacion`, `resultados_encuesta`, `retencion_resumen` (con validación interna) y las de retención, accesibles solo para la llave de servicio.

## Piezas con comportamiento especial

- **Pagos:** el residente inicia el pago (`iniciarPago`); el monto sale de la base. Mercado Pago avisa a `/api/mercadopago/webhook`, que consulta el pago a la API (fuente de verdad) y marca la cuota como pagada con folio `MP-…`. También se concilia al regresar el usuario.
- **Finanzas:** las cuotas (`cuotas`) se pagan con **abonos** (`abonos`, con folio consecutivo `R-AAAA-NNNNN` por condominio) mediante las funciones `registrar_abono` (administrador) y `abono_en_linea` (Mercado Pago, solo llave de servicio, idempotente por referencia). Los recargos se calculan con `aplicar_recargos`. La **automatización diaria** (`private.finanzas_diario`, programada con pg_cron a las 12:00 UTC) genera las cuotas del mes, aplica recargos y genera recordatorios de los condominios que la activaron (`cobranza_reglas.auto_*`), con bitácora en `automatizacion_log`; la ruta `/api/cron/cobranza` (Vercel Cron, 13:00 UTC) envía los correos pendientes. Los pagos son solo por transferencia (CLABE en `cuentas`, función `datos_para_pago`) o captura del administrador. Los reportes (`reporte_morosidad_unidades`, `reporte_movimientos`, `reporte_saldos`, `reporte_morosidad`) son funciones de la base que validan el rol; `src/lib/finanzas.ts` arma el estado financiero y `src/lib/excel.ts` el libro de Excel. Los gastos requieren aprobación del comité; el administrador solo puede crear gastos ya aprobados si son una `importacion` histórica (`src/lib/importar.ts`).
- **Recordatorios de cobranza:** `ejecutarCobranza` genera registros idempotentes por (cuota, tipo, canal) y los envía por correo si hay `RESEND_API_KEY`.
- **Fotos y firma:** se reducen en el dispositivo y se suben directo a Storage (`FotoInput`/`FirmaInput`); solo se guardan rutas. Los enlaces para verlas son temporales y respetan el RLS de la fila.
- **Retención de datos:** `vercel.json` programa `/api/cron/retencion` cada día (09:00 UTC). Solo actúa sobre políticas **activadas** en Panel maestro → Retención (todas nacen desactivadas) y borra primero los archivos y luego las referencias.
- **Landing:** el contenido está en `src/app/(publico)/contenido.ts`; los planes vienen de la tabla `planes`.

## Despliegue

```bash
npx vercel deploy --prod --yes   # desde esta carpeta; proyecto: tge-comunidad
```

Cada cambio de variables de entorno exige volver a publicar. No hay repositorio Git remoto todavía (ver `SEGURIDAD_Y_RESPALDOS.md`).

## Lecciones aprendidas (para no repetir errores)

- `cacheComponents` viene activado por defecto en la plantilla de Next 16 y rompe cualquier página que lea la sesión; está **desactivado** en `next.config.ts`. No lo vuelvas a activar sin migrar las páginas.
- No escribas cookies al dibujar una página; usa una ruta o una acción.
- Al generar código con expresiones regulares desde scripts, verifica que los escapes (`\d`) sobrevivan.
- Prueba siempre con una sesión real antes de dar algo por terminado: las pruebas sin sesión no ejercitan casi nada.
