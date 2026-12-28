# Interfón de caseta (fase 1)

El vigilante llama a una casa, un residente autoriza o no desde su celular, y los dos pueden escribirse. Hablar se enciende aparte, por condominio (ver «Voz»). No se guardan ni se muestran teléfonos: el aviso va a las cuentas de residente de la casa.

## Cómo funciona

1. **Caseta › Llamar a una casa:** número de casa, quién llega y motivo. Antes de llamar, la pantalla dice si la casa tiene los avisos encendidos, si no los tiene o si no tiene cuenta.
2. **Aviso a la casa:** llega a todas sus cuentas de residente y se repite durante 40 segundos. Con Condomia abierta, la llamada aparece encima de cualquier pantalla. En Android el aviso trae los botones Autorizar y No autorizar; en iPhone se toca y se responde en la app.
3. **Respuesta:** vale la primera de la casa. Se admite hasta 5 minutos después de la espera, para quien tarda en abrir el celular.
4. **Registro:** con la autorización, la entrada o la entrega de siempre se abre con la casa ya puesta. Cada autorización sirve para un registro y dura 2 horas.
5. **Sin respuesta:** nunca cuenta como autorizada. La caseta ve la regla que eligió esa casa (abajo). Se puede intentar hasta 3 veces y la casa ve la llamada perdida.
6. **Mensajes:** un hilo por casa, con texto libre y mensajes de un toque. Un mensaje no autoriza una entrada.

## Cómo suena

- **Con Condomia abierta:** un timbre propio, generado en código (`residente/interfon/timbre.ts`), y vibración donde el celular la admite. Suena hasta que alguien de la casa responde, se cierra la hoja o se acaban los 40 segundos. Si responde otra persona de la casa, se calla en unos 2 segundos.
- **Con la app cerrada o el celular bloqueado:** la notificación, con el sonido que el celular use para sus avisos. Se manda al llamar y se repite cada 11 segundos dentro de los 40, mientras la caseta siga en la pantalla de la llamada. Deja de repetirse en cuanto alguien responde.
- **Si el navegador bloquea el sonido:** pasa cuando la persona abrió Condomia y todavía no la ha tocado. La llamada se ve igual y un texto lo explica; al primer toque empieza a sonar. Un toque anterior en cualquier pantalla ya lo deja listo.

Solo se puede comprobar en celulares reales: si el timbre respeta el modo silencio, qué tan fuerte suena, si el celular vuelve a sonar con cada repetición, si el ahorro de batería o No molestar la retrasan, y si llega con la app cerrada. En iPhone los avisos web solo funcionan con Condomia agregada a la pantalla de inicio, sin botones en la notificación y sin vibración desde la página.

## Probarlo en celulares sin tocar producción

1. Crear un proyecto de Supabase aparte, con la estructura de la base y sin datos, y aplicarle `interfon_caseta.sql` e `interfon_reglas_casa.sql`.
2. Publicar esta rama en Vercel como vista previa, con variables propias de Preview que apunten a ese proyecto y llaves VAPID nuevas. Nunca las de producción.
3. Crear un condominio de prueba con una casa, un vigilante, dos residentes y un administrador, con datos inventados.
4. Un Android y un iPhone como residentes y otro celular como caseta. En iPhone, agregar Condomia a la pantalla de inicio; en los dos, encender los avisos.
5. Llamar con: la app abierta, la app en segundo plano, la app cerrada, el celular bloqueado, en silencio, en No molestar y con ahorro de batería. En cada caso anotar si suena, cuántas veces y cuánto tarda.
6. Comprobar que al responder en un celular el otro se calla, y que la llamada sin respuesta muestra la regla de la casa.

## Voz

Con la voz encendida, la casa ve además **Contestar y hablar**. El primero que contesta habla con la caseta y los demás celulares de la casa dejan de sonar. Hablar no autoriza: la entrada se decide con los mismos botones, antes o después de colgar.

- **Cuánto dura:** 3 minutos como máximo. Si se acaba sin que nadie toque un botón, la caseta lee «Contestó sin decidir»: no se deja pasar y se puede volver a llamar. La regla de la casa no aplica, porque es para cuando nadie contesta.
- **Al autorizar no se cuelga:** la caseta ve AUTORIZADO al momento y los dos siguen hablando hasta que alguien toque Colgar, cierre la app o la página, pierda la señal o se acaben los 3 minutos, que cuentan desde que se contestó. Quien sale después de autorizar ya no vuelve a entrar. «No autorizar» y «Terminar la llamada» sí cortan la voz.
- **Quién oye:** solo quien contestó y la caseta que atiende ese condominio. Otra persona de la casa, otra casa, la administración u otra caseta no reciben pase (`interfon_voz` en la base y `/api/interfon/voz`).
- **Qué se guarda:** a qué hora se contestó y qué cuenta lo hizo. La conversación no se graba ni pasa por la base. No se usa ningún teléfono.
- **Si falla la voz,** los botones y los mensajes siguen sirviendo.
- **La caseta** debe permitir el micrófono la primera vez y quedarse en la pantalla de la llamada.

La conversación pasa por LiveKit (`src/lib/voz.ts`). Solo se enciende si existen tres variables en Vercel, que nunca van en el código: `LIVEKIT_URL`, `LIVEKIT_API_KEY` y `LIVEKIT_API_SECRET`. Sin ellas la app se ve y funciona como hoy. Con ellas, la voz solo se oye en los condominios que además tengan encendido **Voz del interfón** en el Panel maestro (`interfon_voz` en `condominios.modulos`), que viene apagado: un condominio puede tener las llamadas con botones y no la voz.

Para ponerla en marcha: aplicar `supabase/migrations/interfon_voz.sql` **antes** de publicar el código, publicar, actualizar el aviso de privacidad, poner las tres variables y encender el módulo en cada condominio. Para apagarla en uno, se apaga su módulo; para apagarla en todos, se quitan las variables y se vuelve a publicar.

`pruebas/voz/correr.sh` prueba todo sin cuentas: dos navegadores que se llaman y se oyen contra un servicio de voz local. Corre en cada cambio (`.github/workflows/interfon-voz.yml`). Falta oírla en equipos reales, sobre todo el eco en la caseta y un iPhone.

### Texto en el aviso de privacidad

En `/privacidad`, al final del párrafo del interfón:

> Si tu condominio usa la voz del interfón, puedes contestar y hablar con la caseta. Usamos tu micrófono solo desde que contestas hasta que cuelgas. No grabamos ni guardamos la conversación; guardamos a qué hora se contestó y qué cuenta lo hizo.

En «5. Proveedores y transferencias», en la lista entre paréntesis, después de los servicios de notificaciones:

> y transmisión de voz del interfón

Va en la página antes de encender la voz en un condominio real. Ese punto ya dice que tratan los datos por cuenta de TGE y que los servidores pueden estar fuera de México. Conviene que lo revise el abogado.

## La casa llama a la caseta

Si nadie contestó una llamada de la caseta, si la caseta la canceló, o si la casa dijo que no, cualquiera de esa casa ve **Llamar a la caseta** durante 30 minutos: en Inicio, en Caseta, en Llamadas y avisos y en la pantalla de esa llamada. Habla con el vigilante y, si quiere que pase, autoriza ahí mismo. Llamar no autoriza: decide el botón.

- **Cuándo no sale:** pasados 30 minutos desde que dejó de sonar; si la casa ya autorizó; si la persona ya entró por la regla de la casa; en las casas de Unidades bloqueadas; si el condominio no tiene encendida la voz, y al tercer intento por la misma visita. En esos casos quedan los mensajes.
- **En la caseta** suena 40 segundos en todos sus equipos, abiertos o con la app cerrada. El primero que contesta habla y los demás se callan. También puede tocar **Ya se fue** o **No puedo contestar**, y la casa lo lee al momento.
- **La visita ya se fue:** el vigilante toca «Ya se fue», o lo dice al contestar. Si la casa autoriza de todos modos, queda autorizada como en cualquier llamada, y la entrada se registra solo si la persona vuelve.
- **Si la caseta canceló:** la hoja de la llamada se lo dice a la casa y le ofrece el botón. Si después la caseta volvió a llamar, en Inicio y en Caseta ya no se ofrece la cancelada, solo la más reciente; en la pantalla de cada llamada sigue.
- **De no a sí:** solo se cambia en esa llamada, después de que contestó la caseta y hasta 3 minutos. El vigilante lee «Antes había dicho que no» y a quien dijo que no le llega un aviso. El primer «no» se conserva con su hora; la administración ve además qué cuenta fue. Un sí no se cambia.
- **Dos casas a la vez:** salen en lista, la que lleva más tiempo primero. Con la caseta en otra llamada no se interrumpe: se muestra la espera y se contesta al terminar.
- **Nadie contesta o cambio de turno:** queda como llamada perdida para la caseta, a la vista de quien entre después, y la casa puede volver a llamar o escribir.
- **Cruce:** mientras una casa llama, la caseta no puede llamarle a esa misma casa; lee que le conteste.
- **Qué se guarda** (`interfon_devoluciones`): a qué hora llamó, en qué quedó y qué cuentas llamaron y contestaron. Se borra con la llamada original. La conversación no se graba y no se usa ningún teléfono.
- **En la app de Condomia para celular** el aviso a la caseta llega como uno normal, no como timbre de llamada. La caseta usa el navegador.

`pruebas/voz/casa-llama.sql` revisa las reglas en la base, `casa-llama.mjs` la llamada completa entre dos navegadores y `aviso-casa.mjs` el aviso con la app cerrada. Falta oírlo en el celular de la caseta.

**Orden de publicación:** primero `interfon_casa_llama.sql` y `interfon_casa_llama_cancelada.sql`, después el código, que ya trae el aviso de privacidad del 28 de diciembre de 2026 en `/privacidad`, en la tarjeta y en el correo.

## Si nadie contesta

Cada casa elige su regla en **Residente › Caseta › Si nadie contesta**, una por tipo de llegada: Visitas, Paquetes y entregas, Proveedores y servicios. **Mientras no elija, no se deja pasar.**

| Opción | Para | Qué ve la caseta |
|---|---|---|
| No dejar pasar (en paquetes, «No recibirlo») | Todo | La instrucción, sin botón para registrar |
| Dejar pasar | Visitas, Proveedores | Que pueden pasar, y un botón para registrar con identificación y placa |
| Recibirlo en caseta (lo recibe el residente) | Paquetes | Que el residente recibe ahí su paquete: el vigilante no lo recibe ni deja pasar. Un botón avisa a la casa. El repartidor espera; si nadie llega, se lleva el paquete. No hay botón para registrarlo |
| Entregar en la puerta de mi casa | Paquetes | Que el repartidor entra a dejarlo en la puerta, y un botón para registrarlo con identificación y placa. El modo queda «Entrega en la puerta», sin preguntarlo |
| Que decida el vigilante | Todo | Un botón para registrar con los datos y fotos de siempre |

- **Opción retirada:** «Preguntar a la administración» ya no se ofrece. La base todavía admite ese valor; si una casa lo tuviera, vale como si no hubiera elegido: no se deja pasar.
- **Quién las cambia:** cualquier cuenta de residente activa de la casa. Las demás cuentas reciben un aviso y ven quién las cambió y cuándo. La administración las ve en Administración › Interfón, sin poder cambiarlas.
- **Si se va quien puso la regla** (su cuenta deja de estar activa en esa casa), esa regla deja de valer y vuelve a «No dejar pasar».
- **Casa bloqueada:** no se le llama y ninguna de sus reglas aplica (ver «Casas bloqueadas»).
- **Rastro de lo que entró por regla:** la llamada se queda «Sin respuesta», con la regla que se aplicó y la hora (`regla_aplicada`, `regla_usada_en`), y la visita o el paquete queda ligado a ella (`interfon_regla_id`). Las bitácoras dicen «Nadie contestó: por regla de la casa»; el paquete queda como no autorizado. Una llamada sirve para un solo registro, durante 2 horas, y después ya no se puede responder.
- **Identificación y placa:** la base no acepta un registro por regla sin foto de la INE y sin placa (o «A pie»).
- **Entregas avisadas con «Llamar cuando llegue»:** manda ese aviso y no la regla de la casa: si nadie contesta, no se recibe. La llamada no dice de qué entrega se trata, así que la caseta ve las que avisó esa casa (primero las de la misma empresa) y elige una, o «Ninguna de estas», y entonces sí aplica la regla.
- **Los otros modos de entrega y las entregas sin aviso:** aplica la regla de la casa cuando la caseta llamó y nadie contestó.
- **Qué ve la caseta:** solo la regla de la casa a la que llamó y para ese tipo de llegada.
- **Registro de cambios:** se borra a los mismos días que las bitácoras, menos la última regla de cada tipo, que se queda mientras valga.

### Casas bloqueadas

A las casas de **Unidades bloqueadas** la caseta no les llama. Deber no basta: una casa que debe y no está en esa lista recibe llamadas como siempre. Es la misma lista de los pases y la paquetería, con las fechas y montos de cada condominio, y vale en todos los que tengan el interfón encendido.

- **Caseta:** al escribir el número de esa casa lee que no se le llama y que se atiende solo si el residente acude a la caseta. La base rechaza la llamada aunque la pantalla no haya podido leer la lista.
- **Casa:** lo lee en Inicio, Visitas, Caseta y «Si nadie contesta».
- **Al dejar de estar bloqueada** se le vuelve a llamar en ese momento: con el pago aplicado a sus cuotas, o con un convenio autorizado desde que se registra su primer pago. Si no cumple el convenio, se vuelve a bloquear y se le deja de llamar. Con un convenio solo solicitado o autorizado sin el primer pago, sigue bloqueada.
- **Lo que no cambia:** los mensajes entre la caseta y la casa, y «Visita sin QR», que sirve para registrar a la visita cuando el residente acude a la caseta.
- **Si queda bloqueada con una llamada en curso,** esa llamada no se corta. Ya no se le puede volver a llamar ni registrar por su regla.

### La regla general del condominio se retiró

Antes la administración elegía una sola regla para todas las casas. Ya no decide por ninguna y su formulario desapareció de Administración › Interfón. La columna `interfon_config.sin_respuesta` y la función `interfon_guardar_regla` siguen en la base, sin uso, para poder regresar el código; se borran después en otra migración (los pasos están al inicio de `interfon_reglas_casa.sql`).

En todas la llamada queda «Sin respuesta» en la bitácora y la entrada queda ligada a la regla de la casa, nunca a una autorización. Si la casa contesta tarde, mientras el vigilante llena el registro, manda su respuesta: con un no, la entrada no se guarda; con un sí, queda ligada a esa autorización. Es una instrucción, no un candado: «Visita sin QR» sigue disponible en la caseta como siempre.

## Encenderlo en un condominio

1. Que haya una cuenta de vigilante activa en el celular de la caseta. Sin ella nadie puede llamar.
2. Que los residentes entren a su cuenta y enciendan los avisos. A una casa sin cuenta no se le puede llamar; una casa con cuenta y sin avisos solo se entera con Condomia abierta.
3. Panel maestro › el condominio › Módulos › **Interfón de caseta**. No manda ningún aviso a los residentes: les aparece «Caseta» en su inicio.
4. Probar una llamada a una casa que esté de acuerdo.

La voz queda apagada hasta encender **Voz del interfón** en la misma pantalla. Para dar marcha atrás se apaga el módulo: desaparecen las pantallas y ya no se puede llamar. Lo guardado se borra a los 90 días, como siempre.

Con el interfón encendido, «Entregas esperadas» ofrece llamar a la casa que pidió «Llamar cuando llegue» y «Visita sin QR» pide llamar desde Condomia antes de dejar pasar.

## En qué paquetes va

Pro, Premium y Empresarial. **Mientras esté en piloto** (`piloto: true` en `src/lib/modulos.ts`) ningún plan lo prende solo: queda apagado en los condominios que ya existen, en los nuevos y en las pruebas gratis, y se prende uno por uno en el Panel maestro. Volver a aplicar un plan lo apaga.

Para lanzarlo:

1. Quitar `piloto: true`.
2. Incluirlo en las pruebas gratis: Panel maestro › Pruebas › Guardar, que vuelve a calcular los módulos del plan.
3. Agregar el texto de abajo al aviso de privacidad y avisar a los condominios.
4. Agregar «Interfón de caseta» a la descripción de Pro y Premium en Panel maestro › Planes.

### Texto para el aviso de privacidad (aprobado el 22 de diciembre de 2026)

Ya está en `/privacidad`, unido en un párrafo con la frase de las reglas. Falta en el aviso propio de cada condominio.

> Interfón de caseta, si tu condominio lo usa: guardamos las llamadas de la caseta a tu casa (quién llega, motivo, hora, respuesta y qué cuenta respondió) y los mensajes entre la caseta y tu casa, para autorizar entradas y comunicarte con la caseta. Los mensajes los leen la caseta, las cuentas de tu casa y la administración de tu condominio; el comité no. Se conservan 90 días. El interfón no usa ni muestra tu teléfono.

Las reglas por casa agregan datos que ese texto no menciona. Frase aprobada el 22 de diciembre de 2026, también en `/privacidad`:

> También guardamos las reglas que tu casa elige para cuando nadie contesta, quién las cambió y cuándo. Las ven las cuentas de tu casa y la administración; la caseta ve solo la regla que aplica a cada llamada. La regla vigente se conserva mientras tu casa la use.

## Quién ve qué

| | Llamadas | Mensajes | Quién respondió |
|---|---|---|---|
| Residentes de la casa | Las suyas, desde que tienen cuenta en ella | Los suyos | No |
| Vigilancia | Últimos 7 días | Últimos 7 días | No |
| Administración (rol administrador) | Todas (Administración › Interfón) | Todos, solo lectura | Sí |
| Comité | No | No | No |

El Presidente cuenta como administración, porque su cuenta es de administrador.

El chat dice siempre, de los dos lados, que la administración también puede leer los mensajes. Cuando ella los lee no se marcan como leídos.

Se borran a los mismos días que las bitácoras (hoy 90). Los mensajes no se copian a los respaldos semanales.

## Para ponerlo en marcha

1. Aplicar `supabase/migrations/interfon_caseta.sql`, después `interfon_reglas_casa.sql`, `interfon_voz.sql`, `interfon_reglas_pasar.sql`, `interfon_sin_llamar_adeudo.sql`, `interfon_casa_llama.sql` e `interfon_casa_llama_cancelada.sql`, en ese orden y **antes** de publicar el código.
2. Publicar.
3. Prenderlo en Panel maestro › condominio › Interfón de caseta. El condominio necesita sus casas dadas de alta y una cuenta de vigilante.

Para revertir: primero volver a la publicación anterior en Vercel y después correr los pasos que están al inicio de la migración.

No necesita llaves ni servicios nuevos: usa las VAPID y `SUPABASE_SERVICE_ROLE_KEY` que ya están en Vercel (ver `NOTIFICACIONES.md`).

## Límites conocidos

- La sesión de quien es solo residente dura 30 días desde que escribe su contraseña; usar la app no la alarga (`src/lib/sesion.ts`, `src/proxy.ts`). Quien además tiene otro rol, o es del comité, sigue en 24 horas: el aviso le llega, pero pasado ese tiempo tiene que iniciar sesión para responder.
- «Cerrar sesión» la cierra en todos los equipos de esa cuenta. Sirve si se pierde un celular; también apaga las respuestas desde los demás.
- Con el celular bloqueado es una notificación que se repite, no un timbre continuo como el de una llamada. Eso necesita una app de tienda.
- El sonido con la app cerrada lo pone el celular: la web no puede elegirlo ni alargarlo. En Android cada quien puede escoger uno largo en los ajustes del aviso.
- En Android, según los ajustes del celular, los botones del aviso podrían usarse sin desbloquearlo.
- La respuesta se consulta cada 2 segundos; no usa Supabase Realtime.

## Cómo suena con la app cerrada

- **Android y computadora:** llega un solo aviso y el propio celular lo repite cada 2 segundos (`public/sw.js`). Antes de cada repetición pregunta a `/api/interfon/suena` si la llamada sigue en espera: si ya contestaron, la cancelaron o venció, se calla. Si no puede preguntar, no suena.
- El servidor sigue mandando un aviso cada 11 segundos, por si el celular durmió la repetición. No se manda uno cada 2 segundos porque el servicio de Google frena los avisos que se reemplazan entre sí (20 seguidos y después uno cada 3 minutos por celular).
- **iPhone:** Safari no permite volver a sonar sobre el mismo aviso; se queda en un sonido por envío, cada 11 segundos.
- Android admite un sonido por segundo por app. Desde Android 15 o 16, «Enfriamiento de notificaciones» puede bajar el volumen de avisos seguidos hasta por 2 minutos; se apaga en Ajustes › Notificaciones.
- El patrón de vibración no se puede alargar: Android 8 o posterior usa el del celular.

## Si a una casa no le llega la llamada

1. En ese celular: Residente › Caseta › **Probar el aviso de la caseta**. Sale un aviso al momento y otro a los 15 segundos, que suena seguido, para oírlo con la app cerrada.
2. Si aparece **Activar avisos en este teléfono**, el celular no estaba registrado con esa cuenta: hay que tocarlo. La app también repone sola el registro cuando se perdió en la base.
3. En los registros de Vercel, `interfon: avisos de llamada` dice cuántos equipos aceptaron cada llamada (201) y `push: aviso rechazado`, el código de los que no. No llevan nombres, casas ni direcciones de equipos.
