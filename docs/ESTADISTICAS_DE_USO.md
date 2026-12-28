# Estadísticas de uso (PostHog)

Cuánto y en qué pantallas se usa Condomia, por condominio. Dentro de Condomia solo las ve el **Presidente**, en Administración → Uso de la aplicación (`/admin/uso`).

## Qué se manda a PostHog

Un aviso `pantalla_vista` cada vez que se abre una pantalla, directo del navegador (no suma llamadas a Vercel ni usa la base):

| Dato | Ejemplo |
|---|---|
| `pantalla`: texto de una lista cerrada (`src/lib/uso.ts`) | `/residente/recibo/:x` |
| `grupo` | `residentes`, `administracion`, `vigilancia` u `otros` (contador y proveedores) |
| `medio` | `celular` o `computadora` |
| `condominio` | identificador interno del condominio, sin su nombre |
| `distinct_id` | número al azar del aparato, guardado en el navegador; cambia cada mes |
| Hora | la pone PostHog al recibirlo |

Además van dos instrucciones para PostHog: no crear perfil de persona y no calcular la ciudad.

**No se manda** nombre, casa, correo, cuenta, saldos, textos, fotos, clics, la dirección real de la pantalla ni la de origen. No se usa la librería de PostHog, así que no hay captura automática, grabación de sesiones ni cookies. Como en cualquier conexión, PostHog recibe la IP al contestar; en su nube de la Unión Europea los proyectos nuevos vienen configurados para no guardarla (compruébalo en Settings → Project → General → «Discard client IP data»).

No se registran las pantallas públicas (inicio, pases, encuestas por enlace, registro), el Panel maestro ni a quien activó «no rastrear» en su navegador.

En grupos de muy pocas personas (contador, vigilancia, administración) los números pueden dejar ver qué hace alguien en particular.

## Quién las ve

| Rol | ¿Las ve en Condomia? |
|---|---|
| Presidente | Sí, solo las de su condominio |
| Administrador sin marca de Presidente | No |
| Comité, residente, vigilante, contador, proveedor | No |
| Superadministrador (Panel maestro) | No, salvo que además sea Presidente. Es quien enciende el módulo y nombra al Presidente |

Las cifras no se guardan en la base de Condomia. El servidor las pide a PostHog después de comprobar al Presidente, y siempre con el condominio de su sesión. **Quien tenga acceso a la cuenta de PostHog ve las de todos los condominios:** no invitar a nadie a esa cuenta.

## Encender

1. **Antes:** publicar el aviso de privacidad con los textos de abajo.
2. Crear la cuenta en <https://eu.posthog.com/signup> (Unión Europea; no se puede usar la de Estados Unidos). No hace falta instalar el código que PostHog ofrece.
3. En Settings → Project copiar el **Project token** (`phc_…`) y el **Project ID** (número).
4. En los ajustes de la cuenta (Settings → Personal API keys) crear una llave con permiso **Query: Read** y ningún otro; si pregunta a qué proyecto da acceso, solo a ese (`phx_…`; se muestra una sola vez).
5. En Vercel, Settings → Environment Variables, solo Production: `POSTHOG_TOKEN`, `POSTHOG_PROJECT_ID` y `POSTHOG_API_KEY` (esta como *Sensitive*). Volver a publicar.
6. En Panel maestro → condominio → Módulos, encender «Estadísticas de uso». Está apagado en todos, y «Aplicar los módulos del plan» lo vuelve a apagar.

Para apagarlo basta el paso 6 al revés: deja de registrar en cuanto cada persona vuelve a abrir la aplicación.

**Costo:** el primer millón de avisos al mes es gratis y sin tarjeta (posthog.com/pricing, visto el 27 dic 2026). Con unas 100 cuentas se esperan menos de 50,000.

## Textos para el aviso de privacidad

- **Sección 2, un punto más:** «Estadísticas de uso, si tu condominio las tiene encendidas: qué pantalla de la aplicación se abre, la hora, si fue en celular o computadora, el tipo de cuenta (residente, administración, vigilancia u otro) y un número al azar que guardamos en tu aparato y que cambia cada mes. No incluyen tu nombre, tu casa, tu correo ni lo que escribes. Las ve el Presidente de tu condominio. Si activas en tu navegador la opción de no ser rastreado, no se registran.»
- **Sección 5, en la lista de proveedores:** «y estadísticas de uso (PostHog, con servidores en la Unión Europea)».
- **Sección 8, al final:** «También guardamos en tu aparato un número al azar para contar el uso de la aplicación; no se usa para publicidad ni para saber quién eres.»

## Al agregar una pantalla

Se agrega su nombre en `src/lib/uso.ts`; si falta, no se registra. `bash pruebas/uso/correr.sh` lo revisa, junto con los permisos.
