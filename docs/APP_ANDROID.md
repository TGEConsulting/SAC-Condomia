# La app de Android: descargarla desde Condomia

Quienes entran a Condomia desde Android, en condominios con interfón de caseta, ven un aviso con el botón **Descargar**. La descarga empieza ahí mismo, sin abrir otra página; instalarla la confirma cada persona, porque Android no permite otra cosa. En iPhone no aplica.

Hoy **lo ven todos los roles** (`"para": "todos"` en `src/lib/instalador-android.json`), con la 0.8.1, que deja elegir entre seis tonos para las llamadas de la caseta y vuelve a entrar sola si no llega la voz de la caseta; la app se ofrece a todos los roles desde el 29 de diciembre de 2026. Las casas lo ven desde el 28, con la 0.6.1, la primera cuyo timbre se oyó en un Samsung real, también bloqueado. La 0.7.0, la 0.8.0 y la 0.8.1 salieron con pruebas en celulares simulados, sin probarse antes en uno real. Encenderlo o apagarlo solo cambia lo que se ve en pantalla: no manda avisos ni correos.

La 0.8.2, que permite entrar con huella ([ENTRAR_CON_HUELLA.md](ENTRAR_CON_HUELLA.md)), está anotada en `prueba` desde el 30 de diciembre de 2026: solo se le ofrece al superadministrador.

## Qué ve cada quien

| Equipo | Qué pasa |
|---|---|
| Android, en el navegador o desde el ícono de Condomia | Aviso arriba de las pantallas de cada rol. Al tocar «Descargar» cambia por los pasos para instalar. «Ahora no» y «Listo» lo quitan 7 días; queda en la campana › «Descargar la app para Android» |
| Android que ya usa la app | Nada. Se reconoce por la huella del modelo en `celulares_app` |
| Dentro de la app | Nada, salvo que haya una versión más nueva: «Actualizar» |
| iPhone y computadora | Nada. Si abren `/residente/app`, una explicación corta |
| Vigilancia, administración, contador y proveedores | Lo mismo, con otro texto, solo con `"para": "todos"` |

## Dónde vive el instalador

1. El flujo **Instalador de Android** (`.github/workflows/movil-instalador.yml`) lo compila, lo firma y lo deja en Releases de GitHub. Corre solo a mano y desde `main`.
2. Su versión, tamaño y huella se anotan en `src/lib/instalador-android.json`.
3. Al publicar, `scripts/instalador-android.mjs` lo trae, comprueba la huella y lo deja en `condomia.mx/app/Condomia-<versión>.apk`. Si no coincide, la publicación se detiene y Condomia se queda como estaba.

`https://condomia.mx/app/condomia.apk` siempre lleva a la última versión. Cualquiera con ese enlace puede descargarla; sin una cuenta de Condomia no sirve de nada.

Para probar una versión sin cambiarle la suya a los vecinos, se anota aparte, con los mismos cuatro datos, en `"prueba": { "version", "codigo", "sha256", "bytes" }`. Solo la ve el superadministrador, en el navegador, y también está en `https://condomia.mx/app/condomia-prueba.apk`. Dentro de la app no se ofrece, porque «Actualizar» siempre descarga la de todos. Al terminar, esos datos pasan a ser los principales y se quita `prueba`.

Si el repositorio se vuelve privado, la versión ya publicada se sigue tomando de condomia.mx, pero una nueva necesitaría otro lugar para guardarse.

## La firma (una sola vez, la hace el dueño)

Android solo actualiza una app si la versión nueva trae la misma firma. La versión que se prueba hoy («Condomia (prueba)») usa una firma temporal que GitHub puede borrar: no sirve para repartirla.

1. En la carpeta de Condomia, en Windows: `powershell -ExecutionPolicy Bypass -File movil\crear-firma.ps1`. Crea la carpeta `Documentos\Firma de Condomia`.
2. En GitHub › Settings › Secrets and variables › Actions, crear `FIRMA_ANDROID` y `FIRMA_ANDROID_CLAVE` con el contenido de los dos archivos de texto del mismo nombre.
3. Guardar una copia privada de la carpeta fuera de esa computadora, en una USB o en una nube propia. No se manda por chat ni por correo. Si se pierde, los vecinos tendrían que quitar la app para instalar otra versión.

## Orden para encenderlo

1. Unir y publicar este código. No cambia nada a la vista.
2. Crear la firma y correr **Instalador de Android**. Aquí el archivo queda público.
3. Anotar lo que imprime en `src/lib/instalador-android.json`, con `"para": "prueba"`, y publicar. Solo lo ve el superadministrador en su cuenta de residente.
4. Instalarla desde ese botón en un celular real, abriendo Condomia desde el ícono. Quitar antes «Condomia (prueba)», o sonarían las dos.
5. Cambiar a `"para": "residentes"`, o a `"todos"` para que también salga a los demás roles, y publicar. A los demás roles les sirve desde la 0.7.0: antes no tiene cámara para leer los QR, no descarga los Excel y no suena cuando una casa llama a la caseta. Con eso el correo de privacidad deja de decir que la app está en pruebas.

Para apagarlo: `"para": "nadie"` y publicar. Si urge, en Vercel › Deployments, **Instant Rollback** al despliegue anterior a este cambio; tarda segundos, pero también quita lo que se haya publicado después. Quien ya la instaló la conserva.

## Versiones siguientes

Subir `versionCode` y `versionName` en `movil/android/app/build.gradle`, unir, correr el flujo y anotar los datos nuevos. Casi todo lo que cambia en Condomia no necesita otra versión, porque la app muestra condomia.mx.

Dentro de la app sale «Hay una versión nueva». «Actualizar» abre un momento el navegador para descargarla, y se instala encima sin perder la sesión.

## Verificación de desarrolladores de Google

Revisado el 27 de diciembre de 2026 en las páginas oficiales:

- La expansión mundial [empieza en enero de 2027](https://developer.android.com/blog/posts/android-developer-verification-2027) y toma varios meses, sin fecha por país. Cubre todas las formas de instalar en celulares certificados con Android 8 o más.
- Cuando llegue a México, una app sin registrar no se podrá instalar **ni actualizar**, salvo con un ajuste para usuarios avanzados que [tarda 24 horas](https://support.google.com/android/answer/17588095).
- Hay que verificar la identidad del dueño y registrar `mx.condomia.app` con la huella de su firma. Se hace en [Android Developer Console](https://support.google.com/android-developer-console/answer/16604405) (US$25 una vez, sin límite de celulares) o en Google Play Console, que [también sirve para lo que se reparte fuera de Google Play](https://developer.android.com/developer-verification/guides/faq).
- La cuenta gratuita de distribución limitada llega a 50 celulares y pide autorizar cada uno: no alcanza para un condominio de 95 casas.
- Conviene Google Play Console: cuesta lo mismo y deja publicar después en la tienda, donde las actualizaciones son automáticas. Una cuenta personal nueva necesita antes [12 personas probándola 14 días](https://support.google.com/googleplay/android-developer/answer/14151465). En Play App Signing hay que elegir «usar mi propia firma» y subir esta misma, para que quien la descargó de Condomia no tenga que reinstalar.

## Google Play

La versión para la tienda, su firma y lo que pide Google: [GOOGLE_PLAY.md](GOOGLE_PLAY.md).

## Probarlo

- `CHROMIUM=<ruta> bash pruebas/app-android/correr.sh`: a quién le sale, qué descarga en cada equipo y que no se publique otro archivo.
- `.github/workflows/movil-descarga.yml`: en emuladores con Android 14 y 16 en español de México, la descarga desde Chrome, la instala tocando lo que toca una persona y la actualiza.
