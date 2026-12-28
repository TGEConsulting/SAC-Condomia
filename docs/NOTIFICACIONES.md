# Notificaciones: en la app, push y WhatsApp

## Qué ya funciona (sin configurar nada)
- **Notificaciones en la app:** el residente ve una campana con el número de avisos sin leer en el encabezado, y la lista en `/residente/notificaciones`. Se generan solas con:
  - los recordatorios de cobranza cuando el canal «Notificación en la app» está marcado (Cobranza → Recordatorios y recargos);
  - cada comunicado nuevo que publica el administrador.
  - la pregunta diaria de las 8:45 (hora de México) por las visitas sin salida y las entregas sin confirmar del día anterior: a lo más un aviso de visitas y uno de entregas por casa, sin correo.
- Solo las reciben los residentes que ya tienen cuenta con su unidad.
- **Confirmar con el residente:** la casa tiene 3 días desde el registro (o desde la fecha programada de la entrega) para contestar en Visitas → Por confirmar. Sin respuesta se cierra a las 6:32 con el comentario «Se cierra sin confirmar por residente» y sin avisar. «Sigue dentro» y «Aún no llega» empiezan otros 3 días; «No la tengo» la deja abierta y avisa a la administración. Migración: `confirmar_con_residente.sql` (antes que el código). Pruebas: `pruebas/confirmar/preparar.sh`.

## Push al teléfono (avisos aunque la app esté cerrada)
Necesita llaves VAPID. **Tú** las generas y las cargas en Vercel (yo no las manejo):

```bash
npx web-push generate-vapid-keys
```

Variables en Vercel (Production):
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: la llave pública.
- `VAPID_PRIVATE_KEY`: la llave privada (secreta).
- `VAPID_SUBJECT` (opcional): `mailto:tge.consulting@outlook.com`.
- `SUPABASE_SERVICE_ROLE_KEY` y `CRON_SECRET` (ya necesarias para el cron).

Después de cargarlas hay que volver a desplegar. Cada residente entra a la campana → **Activar avisos en este teléfono**. En iPhone solo funciona si antes agrega la app a la pantalla de inicio (iOS 16.4 o superior). Los push se entregan al publicar un comunicado y en la tarea diaria de las 7:00.

## App de Condomia para celular (Android, en borrador)
Recibe los mismos avisos por Firebase, y la llamada de la caseta suena como llamada. Se activa con `FIREBASE_CUENTA_DE_SERVICIO` en Vercel y las migraciones `celulares_app.sql`, `celulares_app_cifrado.sql` y `celulares_app_olvidar.sql`; sin ellas nada cambia. Cada aviso va cifrado para ese celular: Google lo entrega sin poder leerlo. Pasos en `movil/README.md`.

## WhatsApp (API oficial de Meta)
Requiere cuentas y trámites tuyos:
1. Una cuenta de **Meta Business** y una app de **WhatsApp Business Platform** (Cloud API) con un número de teléfono dedicado.
2. Crear y obtener la aprobación de Meta de una **plantilla** en español (categoría «Utilidad») con 4 variables en este orden: `{{1}}` nombre, `{{2}}` concepto, `{{3}}` saldo, `{{4}}` fecha de vencimiento. Ejemplo: «Hola {{1}}, te recordamos tu cuota {{2}} por {{3}}, con vencimiento {{4}}. Gracias. SAC Condomia».
3. Variables en Vercel: `WHATSAPP_TOKEN` (token permanente del usuario del sistema), `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE_RECORDATORIO` (nombre de la plantilla) y, si no es `es_MX`, `WHATSAPP_TEMPLATE_IDIOMA`.
4. En Cobranza → Recordatorios y recargos, marcar el canal **WhatsApp**.

Los mensajes se envían a los **celulares del Directorio** de la unidad (propietarios y residentes); los números de 10 dígitos se toman como México (+52). Meta cobra por conversación de plantilla; revisa su tarifa vigente. Los contactos deben haber aceptado recibir mensajes: confirma ese consentimiento antes de activarlo (ver aviso de privacidad).
