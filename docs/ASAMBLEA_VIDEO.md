# Videoconferencia y voto en vivo en Asambleas

Las casas entran a la Asamblea por video desde Condomia y votan cada punto en la misma pantalla, sin salir de la llamada. Viene apagada en todos los condominios.

## Cómo funciona

1. **Administración › Asambleas:** la Asamblea lleva la casilla «Con videoconferencia». Las casas leen que la habrá.
2. **Abrir videoconferencia:** la abre la administración cuando quiera, antes o después de iniciar la Asamblea. No manda avisos: el botón «Entrar y votar» aparece en la Asamblea de cada casa.
3. **La casa entra** a ver y oír, sin cámara ni micrófono. Al entrar queda registrada su asistencia.
4. **La palabra:** la casa toca «Pedir la palabra»; la administración ve la lista en orden y la da o la quita. Solo entonces la casa puede encender micrófono y cámara. Al quitarla, el servicio corta su voz y su cámara.
5. **Votar:** la administración abre un punto y la boleta aparece en todas las pantallas (en las pruebas, entre 2 y 5 segundos). Al cerrarlo, todas ven el resultado. La administración ve el conteo y el quórum al momento.
6. **Pantalla compartida:** solo la administración, desde una computadora.
7. **Terminar:** «Terminar videoconferencia» o «Cerrar asamblea» sacan a todos. Si a nadie se le ocurre, la sala deja de admitir gente a las 8 horas y cada pantalla cuelga sola.

Si a alguien se le corta el video, la votación sigue en su pantalla. Quien prefiera no entrar puede votar como siempre, desde su Asamblea.

## Reglas

- **Un voto por casa,** como siempre: el último reemplaza al anterior mientras la votación siga abierta. Pueden entrar varias cuentas de la misma casa; cada una gasta una conexión.
- **Quórum:** en una Asamblea con videoconferencia cuentan las casas que entraron, las que votaron y las registradas en persona. Confirmar desde antes y no llegar ya no cuenta. En las demás Asambleas no cambia nada: cuenta quien confirmó.
- **Votos y cierre a la vez:** un voto que llega mientras se cierra la votación espera; si ya se cerró, no entra. Antes podía quedar guardado después del conteo.
- **Casas con adeudo:** Condomia no les impide votar, ni antes ni ahora. Ver «Falta decidir».
- **Nombres:** en la videoconferencia cada quien sale como «Casa 104» o «Administración». La identidad la firma el servidor y nadie puede cambiársela. La administración ve el nombre en la lista de asistencia.
- **Quién no entra:** la caseta, el contador, los proveedores y quien no es de ese condominio.
- **No se graba.** Se guarda la hora en que entró cada casa (`asamblea_asistencia.conectada_en`).

## Costo

Usa LiveKit, el mismo servicio de la voz del interfón. Precios leídos el 31 de diciembre de 2026 en livekit.com/pricing y límites en docs.livekit.io (Quotas and limits):

| Plan | Al mes | Minutos-persona | Datos | Conexiones a la vez |
|---|---|---|---|---|
| Build | US$0 | 5,000 | 50 GB | 100 |
| Ship | US$50 | 150,000 (después US$0.0005 cada uno) | 250 GB (después US$0.12 por GB) | 1,000 |

Un minuto-persona es una persona conectada un minuto. Para una Asamblea de 4 h 27 min (267 minutos):

- 16 casas: 4,272 minutos y unos 22 GB. Cabe en el plan gratis.
- 95 casas: 25,365 minutos y unos 135 GB. Necesita Ship, donde cabe casi dos veces al mes (el límite son los datos).
- El plan gratis alcanza para unas 18 casas durante esas 4 h 27 min, o 41 casas durante 2 horas.

Los datos son un cálculo con una cámara y una pantalla compartida ligera (0.7 Mbps por casa). Con dos cámaras y pantalla todo el tiempo, 95 casas llegarían a unos 330 GB: US$10 más.

**Cuidado con el plan gratis:** los minutos y las conexiones son los mismos del interfón y de todos los proyectos gratis de la cuenta. Al acabarse, LiveKit rechaza conexiones nuevas hasta el día 1 del mes siguiente: la caseta se quedaría sin voz (las llamadas con botones siguen). Por eso la sala admite 90 casas a la vez. Después de contratar Ship se sube con `ASAMBLEA_MAX_CONEXIONES` en Vercel (por ejemplo 200). No encontramos escrito cómo se regresa de Ship a Build; hay que verlo en la cuenta antes de contratar.

## En la app de Android

La app abre Condomia dentro de sí misma y ya declara cámara y micrófono; su navegador interno los presta a condomia.mx (Capacitor 9.2.0). Según el código, funciona en la 0.8.1 y la 0.8.2 sin publicar otra versión. Falta comprobar en un celular real: el permiso de la cámara, el eco, que la pantalla no se apague y qué pasa al cambiar de app o recibir una llamada. En la ficha de Google Play hay que mencionar que la cámara también se usa en la videoconferencia.

En iPhone funciona desde Safari o Condomia en la pantalla de inicio; tampoco se ha probado en uno real.

## Antes de usarla para decidir

La ley de condominios de cada estado y el Reglamento de cada condominio dicen si una casa que asiste a distancia cuenta para el quórum y si su voto vale. Condomia registra la asistencia y el voto; no decide si son válidos. Cada condominio lo confirma con su abogado.

## Falta decidir

- Si las casas con adeudo deben dejar de votar en Condomia. Necesita definir a quién se le quita (dos cuotas ordinarias o una extraordinaria, sin convenio al corriente) y poder apagarlo en las Asambleas donde sí votan.

## Aviso de privacidad

El aviso publicado dice que el micrófono se usa solo en las llamadas de la caseta y al grabar mensajes, y que se comparte «transmisión de voz del interfón». No menciona la cámara. Hay que actualizarlo **antes** de encender la videoconferencia en un condominio real. Texto propuesto:

En «2. Datos que recabamos»:

> Videoconferencia en Asambleas, si tu condominio la usa: al entrar guardamos la hora y que tu casa asistió. Usamos tu cámara y tu micrófono solo si te dan la palabra y tú los enciendes, y hasta que los apagas, te la quitan o sales. En ese momento te ven y te oyen quienes están en la Asamblea, y apareces con el número de tu casa, no con tu nombre. Condomia no graba la videoconferencia. Otra persona podría grabar su propia pantalla.

En «5. Proveedores y transferencias», en lugar de «transmisión de voz del interfón»:

> transmisión de voz del interfón y de video y voz en las Asambleas

En el punto del interfón, «Fuera de las llamadas, usamos el micrófono solo mientras grabas o dictas un mensaje» pasa a «Fuera de las llamadas y de las Asambleas por video, …».

## Ponerla en marcha

1. Aplicar `supabase/migrations/asamblea_video.sql`. Va **antes** del código.
2. Publicar el código. Todo sigue apagado.
3. Encender **Videoconferencia en Asambleas** en el Demo (Panel maestro › Módulos) y probar con dos celulares.
4. Aviso de privacidad nuevo, con su fecha.
5. Si se esperan más de 18 casas: plan Ship y `ASAMBLEA_MAX_CONEXIONES`.
6. Encenderla en el condominio.

Para apagarla se apaga el módulo. Los pasos para deshacer la base están al inicio de la migración.

## Pruebas

`pruebas/asamblea/correr.sh` hace una Asamblea completa con datos inventados: 21 comprobaciones de la base, y la administración con varias casas en navegadores con cámara y micrófono simulados. Corre en cada cambio (`.github/workflows/asamblea-video.yml`). `CASAS=12` prueba con más casas.
