# Interfón de caseta (fase 1)

El vigilante llama a una casa, un residente autoriza o no desde su celular, y los dos pueden escribirse. Sin voz todavía. No se guardan ni se muestran teléfonos: el aviso va a las cuentas de residente de la casa.

## Cómo funciona

1. **Caseta › Llamar a una casa:** número de casa, quién llega y motivo. Antes de llamar, la pantalla dice si la casa tiene los avisos encendidos, si no los tiene o si no tiene cuenta.
2. **Aviso a la casa:** llega a todas sus cuentas de residente y se repite durante 40 segundos. Con Condomia abierta, la llamada aparece encima de cualquier pantalla. En Android el aviso trae los botones Autorizar y No autorizar; en iPhone se toca y se responde en la app.
3. **Respuesta:** vale la primera de la casa. Se admite hasta 5 minutos después de la espera, para quien tarda en abrir el celular.
4. **Registro:** con la autorización, la entrada o la entrega de siempre se abre con la casa ya puesta. Cada autorización sirve para un registro y dura 2 horas.
5. **Sin respuesta:** nunca cuenta como autorizada. Se puede intentar hasta 3 veces y la casa ve la llamada perdida.
6. **Mensajes:** un hilo por casa, con texto libre y mensajes de un toque. Un mensaje no autoriza una entrada.

## Quién ve qué

| | Llamadas | Mensajes | Quién respondió |
|---|---|---|---|
| Residentes de la casa | Las suyas, desde que tienen cuenta en ella | Los suyos | No |
| Vigilancia | Últimos 7 días | Últimos 7 días | No |
| Administración | Todas (Administración › Interfón) | No | Sí |

Se borran a los mismos días que las bitácoras (hoy 90). Los mensajes no se copian a los respaldos semanales.

## Para ponerlo en marcha

1. Aplicar `supabase/migrations/interfon_caseta.sql` **antes** de publicar el código.
2. Publicar.
3. Agregar los mensajes y el registro de llamadas al aviso de privacidad.
4. Prenderlo en Panel maestro › condominio › Interfón de caseta. Nace apagado en todos.

No necesita llaves ni servicios nuevos: usa las VAPID y `SUPABASE_SERVICE_ROLE_KEY` que ya están en Vercel (ver `NOTIFICACIONES.md`).

## Provisional, por decidir

- **En qué paquetes va:** en ninguno; se prende a mano. Se cambia en `src/lib/modulos.ts`. Cambiar el plan de un condominio lo apaga, igual que con Mercado vecinal.
- **Quién lee los mensajes:** la caseta y la casa. Se cambia en la política `interfon_mensajes_sel`.
- **Qué hace la caseta si nadie contesta:** se le recuerda la regla de su condominio, sin impedirle nada. El texto está en `src/lib/interfon.ts`.

## Límites conocidos

- La sesión dura 24 horas (`src/proxy.ts`). A quien no haya entrado ese día, el aviso le llega, pero tiene que iniciar sesión para responder.
- Con el celular bloqueado es una notificación, no un timbre.
- En Android, según los ajustes del celular, los botones del aviso podrían usarse sin desbloquearlo.
- La respuesta se consulta cada 2 segundos; no usa Supabase Realtime.
