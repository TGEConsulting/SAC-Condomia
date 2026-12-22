# App de Condomia para celular (borrador)

Envuelve condomia.mx y agrega lo que la web no puede: que la llamada de la caseta **suene como una llamada**, con la app cerrada y el celular bloqueado. Por ahora solo Android. Está aparte de la web: nada de esta carpeta se publica en condomia.mx.

## Qué hace la llamada en Android

- Suena y vibra seguido con el tono de llamada del celular, y respeta silencio y No molestar.
- Con el celular bloqueado, enciende la pantalla y se abre completa, con **Autorizar** y **No autorizar**. Con el celular en uso sale arriba, con **Rechazar** y **Contestar**.
- **Contestar** solo abre la pantalla. **Rechazar** solo calla ese celular: no le responde a la caseta.
- **Autorizar** pide desbloquear el celular si está bloqueado con clave, huella o rostro. **No autorizar** no lo pide.
- Se calla al contestar, al rechazar, con los botones de volumen, cuando responde otra persona de la casa, cuando la caseta cancela o cuando se acaba el tiempo. Si nadie contestó, queda un aviso de llamada perdida.

## Cómo está hecha

Capacitor 9 abre `https://condomia.mx/panel`; la llamada es código propio de Android en `android/app/src/main/java/mx/condomia/app/caseta`.

| Archivo | Para qué |
|---|---|
| `AvisosService` | Recibe el aviso de Firebase |
| `TimbreService` | Hace sonar la llamada y la calla. Vive lo que dura la llamada |
| `Avisos` | La notificación de llamada y su sonido |
| `LlamadaActivity` | La pantalla para responder |
| `Servidor` | Pregunta y responde por las rutas que ya existen: `/api/interfon/suena` y `/api/interfon/responder` |
| `AjustesTimbreActivity` | Revisa los permisos y deja probar el timbre |

La documentación de Capacitor dice que `server.url` no está pensado para producción. Se usa porque las pantallas de Condomia se arman en el servidor y no se pueden empacar dentro de la app; es el riesgo principal en la revisión de Apple.

El tono lo pone la notificación, no un reproductor: desde Android 17 una app no puede reproducir audio por su cuenta en segundo plano sin más permisos.

## Compilar y probar

`.github/workflows/movil-android.yml` compila en cada cambio de esta carpeta y corre `LlamadaTest` en emuladores de Android 11, 14 y 16, contra una caseta simulada dentro del propio aparato. En una computadora con Android Studio y Node 24:

```bash
cd movil
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug
```

En Android 11 fallan las pruebas que revisan el tono: en ese emulador tampoco suenan los avisos del propio sistema. Falta comprobarlo en un celular real con esa versión.

La versión de prueba instala dos íconos: «Condomia (prueba)» y «Probar timbre». El segundo sirve sin Firebase ni caseta. La firma cambia en cada compilación: para instalar una nueva hay que quitar la anterior.

## Lo que falta para que llame la caseta

1. **Firebase:** crear el proyecto, registrar `mx.condomia.app` y poner `google-services.json` en `android/app/` (no se sube al repositorio).
2. **Registrar cada celular:** una tabla como `suscripciones_push` para los registros de Firebase, y que la app mande el suyo al iniciar sesión y lo borre al cerrarla.
3. **Mandar la llamada:** en `src/lib/push.ts`, junto a los avisos web. Mensaje de datos con prioridad alta y caducidad igual a los segundos que quedan. Todos los valores son texto:

   ```json
   { "llamada": "<id>", "intento": "1", "segundos": "38", "titulo": "Llaman de la caseta", "cuerpo": "…" }
   ```

   Y al responder o cancelar, para callar a los demás celulares de la casa: `{ "tipo": "fin", "llamada": "<id>" }`.
4. **Un solo timbre por celular:** no mandar el aviso web a quien ya tiene la app, o sonarían los dos.
5. **Pedir los permisos** de avisos y pantalla completa la primera vez que se inicia sesión.

El identificador `mx.condomia.app` ya no se puede cambiar después de publicar en Google Play.

## Antes de las tiendas

- Eliminar la cuenta desde la app y desde una página web: lo piden Apple y Google, y hoy Condomia no lo tiene.
- No vender ni enlazar dentro de la app la suscripción del condominio. Las cuotas de mantenimiento sí se pueden cobrar con los medios actuales.
- Una cuenta de demostración para quien revisa la app.
