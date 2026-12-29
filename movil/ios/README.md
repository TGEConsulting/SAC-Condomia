# App de Condomia para iPhone (borrador)

Envuelve condomia.mx, igual que la de Android, y agrega lo que la web no puede: que la caseta **suene como una llamada** con la app cerrada y el iPhone bloqueado, y hablar con ella. No está en la App Store y Condomia no le manda nada mientras no existan las llaves de Apple.

## Cómo es la llamada

- Sale la pantalla de llamadas del propio iPhone. El tono, el modo silencio y No molestar los decide el iPhone.
- **Contestar** abre la voz. **Rechazar** solo calla ese iPhone: no le responde a la caseta.
- Al contestar, Condomia muestra **Autorizar**, **No autorizar**, **Silenciarme**, **Bocina** y **Colgar**. Apple no deja poner los botones de autorizar en su pantalla. Con el iPhone bloqueado se puede hablar; para autorizar hay que tocar el ícono de Condomia en la llamada y desbloquear.
- Al autorizar siguen hablando hasta que alguien cuelgue; al no autorizar se corta. Dura 3 minutos como máximo. No se graba.
- Si nadie contestó, o si se colgó con el iPhone bloqueado sin decidir, queda un aviso que abre esa llamada.
- Las llamadas no se guardan en Recientes, para que no quede ahí quién visitó la casa.

Apple solo deja sonar así a las llamadas en las que se habla. En un condominio con el interfón sin voz, la llamada llega como un aviso urgente.

## Cómo está hecha

| Carpeta | Para qué |
|---|---|
| `App/App` | El proyecto de Capacitor 9: ícono, permisos y arranque |
| `App/Caseta/Timbre.swift` | Hace sonar la llamada (CallKit), la calla y responde |
| `App/Caseta/Registro.swift` | Las direcciones que Apple le da al iPhone (PushKit y APNs) |
| `App/Caseta/Conversacion.swift` | La voz, con la librería de LiveKit |
| `App/Caseta/Servidor.swift` | Las rutas de Condomia, con la sesión que ya está abierta en la app |
| `App/Caseta/Pantalla.swift`, `Ajustes.swift`, `Navegacion.swift` | Lo que se ve |
| `App/Caseta/CasetaPlugin.swift` | Lo que la página puede pedirle a la app (`src/app/residente/app-celular.ts`) |
| `App/Compartido` | Las claves y cómo se abren los avisos cifrados |
| `App/Avisos` | Extensión que abre cada aviso antes de mostrarlo, con la app cerrada |
| `App/Pruebas`, `pruebas/caseta.mjs` | Las pruebas y la caseta simulada |

El proyecto se abre en Xcode 27: `cd movil && npm ci && npx cap sync ios && open ios/App/App.xcodeproj`. Requiere iOS 16.

### Por dónde pasan los avisos

Condomia los manda directo a Apple (`src/lib/apns.ts`); Google no participa. Salen cifrados con las claves de cada iPhone, igual que en Android (RFC 8291): Apple sabe que hubo un aviso, a qué iPhone y si es una llamada, pero no el título, la casa ni quién llega. Condomia guarda en `celulares_app`, sin cambios en la base, un registro con la forma `ios:<dirección de llamadas>:<dirección de avisos>`. La app no se registra hasta que la persona toca la tarjeta que se lo explica, y al cerrar la sesión deja de usar esas direcciones y borra sus claves.

## Qué se prueba

- `.github/workflows/movil-iphone.yml`, en una Mac de GitHub con un iPhone simulado: cifrado, timbre, responder con la sesión de la página, hablar contra un LiveKit de prueba, y la página dentro de la app.
- `pruebas/voz/iphone.mjs`: lo que Condomia le manda a Apple, contra un Apple simulado.

El iPhone simulado no tiene pantalla de llamadas: acepta cada llamada y la cuelga solo, así que las pruebas contestan y cuelgan sin ella.

**Solo se puede probar en un iPhone real:** esa pantalla, que la llamada llegue con la app cerrada, que suene bloqueado, y que se oigan los dos lados con su micrófono y su bocina.

## Para probarla en un iPhone

Lo hace el dueño de la cuenta, en este orden:

1. Abrir la cuenta en el programa de desarrolladores de Apple (US$99 al año).
2. Registrar `mx.condomia.app` con Push Notifications y Keychain Sharing, y `mx.condomia.app.avisos` con Keychain Sharing.
3. Crear una llave de APNs. Es secreta: va solo en Vercel, ambiente Production, como `APNS_LLAVE` (el archivo `.p8` completo), `APNS_LLAVE_ID` y `APNS_EQUIPO`.
4. Mencionar a Apple en el Aviso de privacidad y publicar.
5. Subir la app a TestFlight e instalarla. Sirve desde una Mac con Xcode o desde GitHub, con las llaves de la cuenta como secretos.

Para apagarla basta con quitar las variables de Vercel y volver a publicar.

## Antes de la App Store

- Eliminar la cuenta desde la app: lo pide Apple.
- No vender ni enlazar dentro de la app la suscripción del condominio. Las cuotas de mantenimiento sí se pueden cobrar con los medios actuales.
- Una cuenta de demostración para quien revisa la app, y un video de una llamada.
- Las respuestas de privacidad y de cifrado de App Store Connect las da el dueño de la cuenta.
- Quien ya tenga Condomia como ícono desde Safari, con avisos activos, recibirá los dos: conviene decirle que quite ese ícono.
- Riesgo principal en la revisión: Apple puede rechazar apps que solo muestran una página. La llamada, los avisos y los permisos propios son lo que la distingue.
