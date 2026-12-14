# Mercado vecinal

Venta entre vecinos **dentro de cada condominio**. Un residente pide abrir su tienda, la administración lo aprueba, publica productos con foto y precio, y los vecinos de su mismo condominio le hacen pedidos para recoger o para entrega a su puerta.

## Decisiones de negocio (TGE, 14 dic 2026)
- **Solo dentro del condominio.** Mercado Libre y Amazon quedan para después.
- **Pago directo entre vecinos** (efectivo al recibir o transferencia a los datos que el vendedor captura). La app no cobra, no guarda ni reparte ese dinero. El vendedor solo marca «Pagado» como referencia.
- **TGE gana con una suscripción para publicar**: la paga cada vecino vendedor, cada mes, con Stripe (cuenta de TGE). Sin comisión por venta.
- **Piloto:** Bosque de Ahuehuetes (pendiente de que TGE dé el sí).

## Quién hace qué
- **Residente que compra:** Comunidad → Mercado vecinal. Ve tiendas y productos, hace pedidos, ve el estado en «Mis pedidos», puede cancelar mientras el pedido es «Nuevo» y reportar un problema a la administración.
- **Residente que vende:** «Vender en el mercado». Pide su alta (nombre del negocio, horario, si acepta efectivo, datos para transferencia y acepta las reglas). Una vez aprobado paga su suscripción, publica productos (foto, precio, categoría, ingredientes y alérgenos), los marca agotados, atiende pedidos (Aceptar → Listo → Entregado, o Cancelar con motivo) y marca si ya le pagaron.
- **Administración** (menú Residentes → Mercado vecinal): aprueba o no aprueba solicitudes, pausa, reactiva o da de baja vendedores, oculta productos con motivo, cancela pedidos no entregados y atiende reportes. Todo queda en la Bitácora (filtro «Mercado vecinal»). Al dar de baja, la suscripción del vendedor deja de renovarse.
- **Superadministrador:** enciende el módulo por condominio (ficha del condominio → Módulos → Mercado vecinal), escribe el precio de la suscripción (Panel maestro → Planes → «Mercado vecinal») y puede dar **cortesía** a un vendedor (publica sin pagar), desde la pantalla Mercado vecinal de la administración.

## Avisos al celular
Solicitud nueva (a la administración), solicitud aprobada o no (al vecino), pedido nuevo (al vendedor), pedido aceptado, listo, entregado o cancelado (al comprador; al vendedor si cancela el comprador o la administración) y reporte nuevo (a la administración).

## Suscripción para publicar
- Precio único mensual por vendedor, sin IVA, en `mercado_config.precio_mensual`. Al cobrar se suma 16 % de IVA. **Vacío = «Precio por definir»**: el vendedor ve ese texto y no puede pagar todavía (sí puede tener cortesía).
- Puede publicar quien esté **aprobado** y tenga la suscripción `active`, `trialing` o `past_due` (Stripe reintentando), o tenga cortesía. Si se cancela o queda sin pagar, sus productos dejan de verse solos.
- Cambiar el precio ajusta las suscripciones vivas desde su siguiente mes, sin prorrateo.
- Mismas llaves y mismo webhook que las suscripciones de los condominios (`/api/stripe/suscripciones`); las del mercado llevan `metadata[tipo]=mercado`. El producto de Stripe `sac_condomia_mercado_publicar` se crea solo la primera vez. Solo modo de prueba mientras no exista `SUSCRIPCIONES_MODO=produccion`.
- Pausar a un vendedor **no** detiene su cobro (sus productos dejan de verse). Dar de baja sí lo cancela al final del mes pagado.

## Seguridad (la base de datos manda, no solo las pantallas)
- El módulo está **apagado por defecto**: solo funciona si `condominios.modulos.mercado = true`. Con el módulo apagado la base no deja leer ni escribir nada del mercado (cierra para este módulo el hueco que encontró la auditoría).
- Cada condominio solo ve su mercado. Vigilantes, contadores y proveedores no lo ven.
- Los pedidos solo se crean y cambian con funciones de la base (`mercado_crear_pedido`, `mercado_cambiar_estado`, `mercado_marcar_pagado`), que toman precio y nombre de la base y validan cada paso.
- Un vendedor no puede aprobarse, darse cortesía ni tocar su suscripción; la administración no puede editar productos ajenos (solo ocultarlos).
- Las fotos van al bucket privado `evidencias` en `{condominio}/mercado/` y solo las ve quien puede ver el producto.
- Los datos para transferencia que captura el vendedor los pueden ver los vecinos de su condominio.

## Instalación (en una copia de prueba primero)
1. Aplicar `supabase/migrations/suscripciones_stripe.sql` (PR de suscripciones) y después `supabase/migrations/mercado_vecinal.sql`.
2. Las variables de Stripe y el webhook son los de SUSCRIPCIONES.md; no hace falta nada nuevo.
3. Panel maestro → Planes → Mercado vecinal: escribir el precio cuando se decida.
4. Encender el módulo solo en el condominio piloto.

## Piloto en Bosque de Ahuehuetes (espera el sí de TGE)
1. Encender «Mercado vecinal» en la ficha de Bosque de Ahuehuetes.
2. Decidir quién modera desde la administración.
3. Dar cortesía a los primeros vendedores mientras el precio está por definir, o fijar el precio.
4. Avisar a los vecinos (comunicado) y revisar que el reglamento interno o la asamblea permitan la venta entre vecinos.

## Pendiente antes de cobrar en serio
- Abogado: reglas del mercado (`REGLAS_MERCADO` en `src/lib/mercado.ts`, hoy borrador), términos y aviso de privacidad (datos nuevos: datos bancarios del vendedor, historial de pedidos, fotos).
- Contador: si un mercado sin cobro ni comisión ya cuenta como plataforma de intermediación (artículo 18-J de la Ley del IVA) y el tratamiento de la suscripción.

## Cómo probar (modo de prueba)
1. En la copia de la base, encender el módulo en un condominio de prueba.
2. Con un residente: «Vender en el mercado» → pedir alta. Con el administrador: aprobar.
3. Con el superadministrador: escribir un precio en Planes (o dar cortesía).
4. Con el vendedor: pagar con la tarjeta 4242 4242 4242 4242. Al llegar el aviso de Stripe la tienda queda publicando.
5. Publicar un producto con foto. Con otro residente: hacer un pedido, ver el aviso, seguir los estados.
6. Probar ocultar un producto, pausar al vendedor (sus productos dejan de verse) y apagar el módulo (todo desaparece).
