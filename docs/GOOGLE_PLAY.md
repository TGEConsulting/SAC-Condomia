# Condomia en Google Play

Sirve para que la app de Android se actualice sola. Casi todo Condomia ya cambia sin instalar nada, porque la app muestra condomia.mx; la tienda hace falta para la parte del celular, como el timbre o los permisos.

Nada de esto se publica solo: el paquete se arma a mano, y subirlo, enviarlo a revisión y publicarlo lo hace el dueño en Play Console.

## En qué se distingue de la que se descarga de Condomia

Es el mismo código, la misma versión y la misma firma. Con `-Ptienda` cambia una cosa: no trae la descarga desde Condomia ni dice su versión a la página, así que ahí nunca sale «Actualizar». Google [no permite](https://support.google.com/googleplay/android-developer/answer/16559646) que una app de la tienda se actualice por otro lado.

Quien ya la descargó de Condomia no tiene que quitarla. Google Play la actualiza encima [si tiene la misma firma y un número de versión mayor](https://developer.android.com/google/play/app-updates). Por eso Google debe recibir la firma actual, antes de la primera publicación.

## Armar el paquete

1. Subir `versionCode` y `versionName` en `movil/android/app/build.gradle` y unir a `main`. Google no acepta dos veces el mismo número.
2. Correr **Paquete para Google Play** en Actions, desde `main`. Deja `Condomia-<versión>-GooglePlay.aab` en la página de la corrida.

`movil/tienda.sh` se detiene si el paquete trae la descarga directa, un permiso que no esté en `movil/permisos-tienda.txt`, librerías que no sirvan con páginas de memoria de 16 KB, o si falta Firebase.

`App para Google Play` corre en cada cambio de `movil/`: con una firma de un solo uso, instala en Android 11, 14 y 16 la que se descarga de Condomia, le pone encima la de Google Play, revisa que no se pierda nada y que la llamada de prueba suene con la pantalla apagada.

## Darle la firma a Google (una vez)

En Play Console, dentro de la app: **Protegido con Play › Protección de Play Store › Administrar la firma de apps de Play › Cambiar clave**, y proporcionar una copia de la firma con la herramienta PEPK. Solo se puede [antes de publicar en prueba abierta o producción](https://support.google.com/googleplay/android-developer/answer/9842756).

`movil/preparar-firma-google.ps1` hace la copia cifrada en la computadora del dueño, con la herramienta y la clave de encriptación que da esa pantalla. La firma y su contraseña no salen de ahí; el archivo cifrado solo lo abre Google.

## Qué pide Google de la app

| Regla | Cómo se cumple |
|---|---|
| [Eliminar la cuenta](https://support.google.com/googleplay/android-developer/answer/13327111) desde la app y desde una página web | «Eliminar mi cuenta» en Cuenta y en Cambiar de condominio; `condomia.mx/eliminar-cuenta` abre sin sesión |
| [No vender software dentro de la app](https://support.google.com/googleplay/android-developer/answer/10281818) sin cobrar por Google | `src/proxy.ts` no abre ahí la página de planes, la prueba gratis ni el sitio. Las cuotas del condominio y las ventas entre vecinos no entran en esa regla |
| [Pantalla completa](https://support.google.com/googleplay/android-developer/answer/13392821) | Solo para la llamada de la caseta, uso que Google permite. Se declara con un video |
| Servicio en primer plano con micrófono | Solo desde que la persona contesta o llama, hasta que cuelga. Se declara con el mismo video |
| [Contenido de usuarios](https://support.google.com/googleplay/android-developer/answer/9876937) | Solo entran personas invitadas por su condominio; aceptan los términos al crear la cuenta; el Mercado vecinal permite reportar el anuncio o a quien lo publicó |
| Mostrar un sitio web | Google pide [permiso del dueño del sitio](https://support.google.com/googleplay/android-developer/answer/9899034), que aquí es el mismo. La app además agrega la llamada, que la web no puede hacer |

## Cuando alguien pide eliminar su cuenta

La solicitud llega al correo de contacto; la persona recibe una confirmación. El plazo es el del aviso de privacidad: 20 días hábiles.

Todavía no hay un botón para hacerlo. La base no deja borrar una cuenta con actividad, porque 25 relaciones (pagos, incidencias, visitas, reservaciones y otras) apuntan a ella sin borrado en cascada. Se atiende a mano:

1. Contestar a la persona y confirmar que fue ella.
2. Borrar sus inscripciones, celulares, suscripciones de avisos, notificaciones y anuncios.
3. Si ya nada apunta a la cuenta, eliminarla en Supabase › Authentication. Si quedan registros que el condominio debe conservar, cambiar su nombre y su correo por unos que no la identifiquen, quitarle la contraseña y bloquear el acceso.
4. Avisarle qué se eliminó y qué se conserva, y hasta cuándo.

Si llegan varias, conviene hacer una función que lo haga completo y dejarlo en el Panel maestro.

## Al publicarla

- Cambiar el aviso «Descarga la app para Android» y `/app/condomia.apk` para que lleven a Google Play. Quien tiene la 0.5.0 descargada recibe la siguiente al entrar una vez a la tienda.
- Revisar que el aviso de privacidad y las respuestas de «Seguridad de los datos» sigan diciendo lo mismo cada vez que cambie qué se guarda.

## Probar la parte web

`CHROMIUM=<ruta> bash pruebas/google-play/correr.sh`: qué se abre dentro de la app y la solicitud para eliminar la cuenta, con correos inventados.
