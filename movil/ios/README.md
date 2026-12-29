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

## Cuando exista la cuenta de Apple

Abrirla, aceptar contratos, contestar declaraciones y pagar lo hace el dueño de la cuenta. Cada publicación necesita su autorización. Nada de esto está hecho.

### 1. Llaves, para que suene con la app cerrada

1. Registrar `mx.condomia.app` con Push Notifications y Keychain Sharing, y `mx.condomia.app.avisos` con Keychain Sharing.
2. Crear una llave de APNs. Es secreta: va solo en Vercel, ambiente Production, como `APNS_LLAVE` (el archivo `.p8` completo), `APNS_LLAVE_ID` y `APNS_EQUIPO`. Nunca en el repositorio ni en un chat.
3. Decir en el Aviso de privacidad que los avisos del iPhone pasan cifrados por Apple.
4. Traer `main` a esta rama, repetir las pruebas, unir y publicar Condomia. Sin esto el servidor no sabe mandarle nada a un iPhone. Las llaves encienden el envío a partir de la siguiente publicación; quitarlas y volver a publicar lo apaga.

### 2. Prueba con TestFlight, en el iPhone de un vecino

1. Crear la app en App Store Connect y subir una versión firmada. Falta agregar ese paso: puede ser un trabajo de GitHub, con las llaves de la cuenta como secretos, o una Mac con Xcode 27.
2. El vecino entra como [probador externo](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers). Antes hay que crear un grupo interno, y [Apple revisa la primera versión](https://developer.apple.com/testflight/). No darle un papel en la cuenta de Apple.
3. Invitarlo con un enlace público, con límite de una persona: así no hay que capturar su correo. Instala TestFlight y después Condomia.
4. Necesita iOS 16 o posterior, su propia cuenta de residente y un condominio con el interfón y la voz encendidos. Pedirle permiso antes de llamarlo, porque la llamada queda en la bitácora.

Qué probar, en este orden:

- [ ] Tocar la tarjeta que activa las llamadas y aceptar notificaciones y micrófono.
- [ ] Llamada con la app abierta, con la app cerrada y con el iPhone bloqueado. Las tres suenan.
- [ ] Se oyen los dos lados, también con la bocina y con audífonos.
- [ ] Autorizar: la voz sigue hasta que alguien cuelga. No autorizar: se corta.
- [ ] Rechazar: el iPhone se calla y la caseta sigue llamando.
- [ ] Con dos celulares en la casa, al contestar en uno se calla el otro.
- [ ] La caseta cancela: deja de sonar.
- [ ] Cerrar sesión: ya no suena.

### 3. Qué pide la App Store

| Regla | Cómo está |
|---|---|
| [Eliminar la cuenta desde la app](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion) | Ya existe: «Eliminar mi cuenta» en Cuenta, con qué se borra, qué se conserva y el plazo. Se atiende a mano (`docs/GOOGLE_PLAY.md`) |
| [Cuenta de demostración](https://developer.apple.com/app-store/review/guidelines/) para quien revisa | Falta. Una de residente en el condominio Demo, con datos inventados y su casa sin bloqueo, más un video de una llamada completa, porque quien revisa no tiene caseta |
| [Datos que se declaran](https://developer.apple.com/app-store/app-privacy-details/) | Borrador abajo; lo contesta el dueño de la cuenta |
| Aviso de privacidad, en la ficha y dentro de la app | Ya existe en `condomia.mx/privacidad`; falta mencionar a Apple |
| No vender software dentro de la app | `src/proxy.ts` ya no abre ahí los planes ni la prueba gratis: reconoce a `CondomiaApp/`, que esta app también manda |
| Contenido de usuarios (1.2) | El Mercado vecinal permite reportar. Apple también pide poder bloquear a quien abusa: falta revisarlo si el módulo está encendido |
| Más que una página web (4.2) | Riesgo principal. La llamada, la voz y los avisos cifrados son lo que la distingue: explicarlo en las notas de revisión |
| Llamadas en segundo plano (2.5.4) | Solo se usa para la llamada de la caseta |
| Cifrado | App Store Connect pregunta si la app cifra. Usa cifrado estándar para los avisos y la voz; contesta el dueño de la cuenta |

Borrador de los datos que se declaran, para revisar contra el aviso de privacidad vigente. Todos ligados a la persona, ninguno para rastreo ni publicidad:

| Tipo en App Store Connect | Por qué |
|---|---|
| Name, Email Address, Phone Number | La cuenta y el directorio de la casa |
| Physical Address | El condominio y la casa |
| Other Financial Info | Cuotas, pagos y adeudos |
| Photos or Videos | Las que la persona sube, como las de una incidencia |
| Audio Data | Los mensajes de voz a la caseta: se guardan 90 días |
| Other User Content | Mensajes a la caseta, incidencias, reservaciones y anuncios |
| User ID, Device ID | La cuenta y la dirección de Apple para los avisos |
| Product Interaction | Solo si las estadísticas de uso están encendidas; esas no llevan la cuenta |

Al fijar la lista, copiarla también a `App/App/PrivacyInfo.xcprivacy`, que hoy no declara datos.

La voz de una llamada no se graba: se transmite solo mientras dura, y Apple no cuenta como recolección lo que no se conserva después de atenderla.

### 4. Al publicarla

- Avisar a los vecinos con iPhone desde Condomia, sin mostrarles la descarga de Android.
- Quien ya tenga Condomia como ícono desde Safari, con avisos activos, recibirá los dos: conviene decirle que quite ese ícono.
