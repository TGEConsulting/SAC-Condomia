# App de Condomia para celular (borrador)

Envuelve condomia.mx y agrega lo que la web no puede: que la llamada de la caseta **suene como una llamada**, con la app cerrada y el celular bloqueado. Por ahora solo Android. Está aparte de la web: nada de esta carpeta se publica en condomia.mx.

## Qué hace la llamada en Android

- Suena y vibra seguido con un tono de Condomia que cada persona elige en «Timbre de la caseta» (`res/raw`, hechos para Condomia), y respeta silencio y No molestar.
- Con el celular bloqueado, enciende la pantalla y se abre completa, con **Autorizar** y **No autorizar**. Con el celular en uso sale arriba, con **Rechazar** y **Contestar**.
- **Contestar** calla el timbre y, si la caseta tiene voz, abre la conversación; sin voz, solo abre la pantalla. Nunca autoriza la entrada. **Rechazar** solo calla ese celular: no le responde a la caseta.
- Al hablar se puede silenciar el micrófono, colgar, y autorizar o no sin colgar antes. Al autorizar siguen hablando hasta que alguien cuelgue; al no autorizar se corta. Sigue con la pantalla apagada y dura 3 minutos como máximo. Quitar Condomia de las apps recientes también cuelga. No se graba.
- **Autorizar** pide desbloquear el celular si está bloqueado con clave, huella o rostro. **No autorizar** no lo pide.
- En el celular de la caseta suena también cuando una casa le llama. **Contestar** abre esa llamada en Condomia, donde se habla; **Callar este celular** no le responde nada a la casa.
- Se calla al contestar, al rechazar, con los botones de volumen, cuando responde otra persona de la casa, cuando la caseta cancela o cuando se acaba el tiempo. Si nadie contestó, queda un aviso de llamada perdida.

## Cómo está hecha

Capacitor 9 abre `https://condomia.mx/panel`; la llamada es código propio de Android en `android/app/src/main/java/mx/condomia/app/caseta`.

| Archivo | Para qué |
|---|---|
| `AvisosService` | Recibe los avisos de Firebase |
| `Claves` y `Cifrado` | Las claves de este celular y cómo abre sus avisos |
| `Registro` | Pide a Firebase el registro de este celular |
| `CasetaPlugin` | Lo que la página de Condomia puede pedirle a la app |
| `Permisos` | Qué permisos hay y cuáles faltan |
| `TimbreService` | Hace sonar la llamada y la calla. Vive lo que dura la llamada |
| `Avisos` | La notificación de llamada y su sonido |
| `Tono` | Comprueba que el tono se oiga, dice por qué no y lo pone si Android lo calló |
| `LlamadaActivity` | La pantalla para responder |
| `VozService` | La conversación, con la librería de LiveKit. Usa el micrófono desde que se contesta hasta que se cuelga |
| `Descargas` (paquete principal) | Baja los Excel y PDF de Condomia con la sesión abierta y los deja en las descargas |
| `Servidor` | Las rutas de Condomia: `/api/interfon/suena`, `/api/interfon/responder` y `/api/interfon/voz` |
| `AjustesTimbreActivity` | Revisa los permisos y deja probar el timbre |

La documentación de Capacitor dice que `server.url` no está pensado para producción. Se usa porque las pantallas de Condomia se arman en el servidor y no se pueden empacar dentro de la app; es el riesgo principal en la revisión de Apple.

El tono lo pone la notificación. `Tono` comprueba cada 3 segundos si se oye; si Android lo calló y el celular no está en silencio, lo pone la app. Desde Android 17 una app solo puede hacerlo con su pantalla a la vista, que es el caso con el celular bloqueado. «Timbre de la caseta» dice el volumen, por qué no sonaría y qué pasó en la última llamada; eso se guarda solo en el celular.

## Compilar y probar

`.github/workflows/movil-android.yml` compila en cada cambio de esta carpeta y corre las pruebas en emuladores de Android 11, 14, 16 y 17: `LlamadaTest`, contra una caseta simulada dentro del propio aparato, y `VozTest`, con una conversación real contra un LiveKit de prueba. `movil/pruebas-emulador.sh` explica un ajuste que necesita el emulador de Android 11. En una computadora con Android Studio y Node 24:

```bash
cd movil
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug
```

La versión de prueba instala dos íconos: «Condomia (prueba)» y «Probar timbre». El segundo sirve sin Firebase ni caseta. Se baja sin zip, como `Condomia-prueba.apk`, desde la corrida de «App de Android». Las compilaciones usan la misma firma mientras GitHub la conserve (la borra tras 7 días sin compilar); si se pierde, hay que quitar la versión anterior para instalar la nueva.

## Cómo llega la llamada

1. **La app se registra cuando la persona toca el botón de la tarjeta de permisos**, que le dice que sus avisos pasan cifrados por Google. Antes de eso Firebase no sabe de ese celular. La página le pide su registro (`src/app/residente/app-celular.ts` → `CasetaPlugin`) y lo guarda con la cuenta abierta en `celulares_app`. Es un identificador al azar de Firebase: no lleva teléfono. Si entra otra persona en ese celular, pasa a la nueva. Al cerrar la sesión se quita, y la app lo borra también en Firebase; la siguiente persona vuelve a ver la tarjeta.
2. **Condomia manda el aviso** (`src/lib/push.ts` y `src/lib/firebase.ts`) por Firebase, urgente y con caducidad igual a los segundos que quedan. Viaja un solo dato, `cifrado`; al abrirlo en el celular, la app lee esto, todo como texto:

   ```json
   { "llamada": "<id>", "intento": "1", "segundos": "38", "titulo": "Llaman de la caseta", "cuerpo": "…", "url": "…", "voz": "1" }
   ```

   Los demás avisos (visitas, paquetes, comunicados) llegan igual, sin `llamada`, y salen como un aviso común.
3. **Suena uno solo.** Si la persona también activó los avisos en Chrome del mismo celular, ese ya no sale: se reconoce por una huella del modelo, guardada sin el modelo. Si el navegador no dice su modelo, o entró con otra cuenta, suenan los dos. Si la app falla al recibir, el aviso sale al navegador como antes. Dos celulares del mismo modelo con la misma cuenta, uno con la app y otro con Chrome, se confunden: solo sonaría el de la app.
4. **Con la app abierta** suena el tono del celular y la página muestra la hoja para responder, sin otro timbre encima.
5. **Los permisos** se piden con esa misma tarjeta, que abre «Timbre de la caseta». Con «Ahora no» el celular no se registra ni recibe avisos; se activan después en Notificaciones o en Caseta.

La prueba completa sin vigilante está en **Residente › Caseta › Probar el aviso de la caseta**: suena 15 segundos después, con la app cerrada.

## Conectar Firebase

Lo hace el dueño de la cuenta. El plan gratuito alcanza: Firebase no cobra por mandar avisos.

1. En la consola de Firebase, crear un proyecto (Analytics no hace falta) y agregar dos apps de Android: `mx.condomia.app` y `mx.condomia.app.prueba`. Con una sola, la compilación falla.
2. Descargar `google-services.json` después de agregar las dos y guardar su contenido como secreto del repositorio: GitHub › Settings › Secrets and variables › Actions › `GOOGLE_SERVICES_JSON`. Si hay un segundo archivo, va en `GOOGLE_SERVICES_JSONPRUEBA`; `firebase.sh` usa el que traiga las dos apps. Para compilar en una computadora, va en `android/app/`. No se sube al repositorio.
3. En Firebase › Configuración del proyecto › Cuentas de servicio, generar una llave privada. Es secreta. Su contenido completo va solo en Vercel, ambiente Production: `FIREBASE_CUENTA_DE_SERVICIO`.
4. Aplicar `supabase/migrations/celulares_app.sql` y después `celulares_app_cifrado.sql`, las dos **antes** de publicar el código, y publicar.

### Qué ve Google y qué no

Todos los avisos (llamadas, cobranza, multas, paquetes, comunicados) salen cifrados para cada celular, igual que los del navegador (RFC 8291). La clave que los abre se crea en el celular y nunca sale de ahí. Un celular sin claves no se puede registrar, y si un aviso no se puede cifrar no sale por Firebase: le llega al navegador, si lo tiene.

- **Google ve:** que Condomia mandó un aviso, a qué registro de Firebase, cuándo, y cuánto tiempo guardarlo. Ese tiempo es de segundos en una llamada de la caseta y de un día en los demás, así que puede distinguirlas. Todos los avisos pesan lo mismo. Además, lo que Firebase recoge por su cuenta de cada instalación.
- **Google no ve:** el título, el texto, la casa, quién llega, montos ni a qué pantalla lleva.
- **Condomia guarda de cada celular** (`celulares_app`): la cuenta, el registro de Firebase, dos claves para cifrar, una huella del modelo revuelta con la cuenta, y cuándo se registró y se usó por última vez. No el número de teléfono ni el modelo.
- **Se borra en Firebase** al cerrar la sesión y al eliminar la cuenta. Si la app no puede (sin señal, desinstalada, o la cuenta se eliminó desde otro lado), el identificador queda en `celulares_app_por_olvidar` y lo borra la tarea diaria `/api/cron/retencion`. Según su documentación, Google termina de quitar los datos hasta 180 días después.

Para apagarlo basta con quitar la variable de Vercel y volver a publicar: los avisos web siguen como siempre.

## Repartirla

El aviso en Condomia, la firma y las versiones: [docs/APP_ANDROID.md](../docs/APP_ANDROID.md).

El identificador `mx.condomia.app` ya no se puede cambiar después de publicar en Google Play.

## Google Play

Con `-Ptienda` sale la versión de la tienda; se arma y se revisa con `tienda.sh`. Qué pide Google y en qué orden: [docs/GOOGLE_PLAY.md](../docs/GOOGLE_PLAY.md).

## Antes de la tienda de Apple

- No vender ni enlazar dentro de la app la suscripción del condominio. Las cuotas de mantenimiento sí se pueden cobrar con los medios actuales.
- Una cuenta de demostración para quien revisa la app.
