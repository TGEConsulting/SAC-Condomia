# Mercado vecinal

Venta entre vecinos **dentro de cada condominio**. Un residente pide abrir su tienda, la administración lo aprueba, publica productos con foto y precio, y los vecinos de su mismo condominio le hacen pedidos para recoger o para entrega a su puerta.

## Decisiones de negocio (TGE, 14 dic 2026)
- **Solo dentro del condominio.** Mercado Libre y Amazon quedan para después.
- **Pago directo entre vecinos** (efectivo al recibir o transferencia a los datos que el vendedor captura). La app no cobra, no guarda ni reparte ese dinero. El vendedor solo marca «Pagado» como referencia.
- **Publicar es gratis para los residentes.** El mercado va incluido en el paquete del condominio (desde el paquete Pro: Pro, Premium y Empresarial; Básico y Esencial no lo tienen); TGE gana con la suscripción del condominio, no con los vendedores ni con comisión.
- **Solo residentes venden**, y solo si la administración los aprueba.
- **Piloto:** Bosque de Ahuehuetes (pendiente de que TGE dé el sí).

## Quién hace qué
- **Residente que compra:** Comunidad → Mercado vecinal. Ve tiendas y productos, hace pedidos, ve el estado en «Mis pedidos», puede cancelar mientras el pedido es «Nuevo» y reportar un problema a la administración.
- **Residente que vende:** «Vender en el mercado». Pide su alta (nombre del negocio, horario, si acepta efectivo, datos para transferencia y acepta las reglas). Una vez aprobado publica productos (foto, precio, categoría, ingredientes y alérgenos), los marca agotados, atiende pedidos (Aceptar → Listo → Entregado, o Cancelar con motivo) y marca si ya le pagaron.
- **Administración** (menú Residentes → Mercado vecinal): aprueba o no aprueba solicitudes, pausa, reactiva o da de baja vendedores, oculta productos con motivo, cancela pedidos no entregados y atiende reportes. Todo queda en la Bitácora (filtro «Mercado vecinal»).
- **Superadministrador:** enciende el módulo por condominio (ficha del condominio → Módulos → Mercado vecinal). Aplicar el plan Pro, Premium o Empresarial también lo enciende; aplicar Básico o Esencial lo apaga.

## Avisos al celular
Solicitud nueva (a la administración), solicitud aprobada o no (al vecino), pedido nuevo (al vendedor), pedido aceptado, listo, entregado o cancelado (al comprador; al vendedor si cancela el comprador o la administración) y reporte nuevo (a la administración).

## Seguridad (la base de datos manda, no solo las pantallas)
- El módulo está **apagado por defecto**: solo funciona si `condominios.modulos.mercado = true`. Con el módulo apagado la base no deja leer ni escribir nada del mercado (cierra para este módulo el hueco que encontró la auditoría).
- Cada condominio solo ve su mercado. Vigilantes, contadores y proveedores no lo ven.
- Los pedidos solo se crean y cambian con funciones de la base (`mercado_crear_pedido`, `mercado_cambiar_estado`, `mercado_marcar_pagado`), que toman precio y nombre de la base y validan cada paso.
- Un vendedor no puede aprobarse solo; la administración no puede editar productos ajenos (solo ocultarlos). Un vendedor que deja de ser residente activo deja de publicar.
- Las fotos van al bucket privado `evidencias` en `{condominio}/mercado/` y solo las ve quien puede ver el producto.
- Los datos para transferencia que captura el vendedor los pueden ver los vecinos de su condominio.

## Instalación
Esta versión reemplaza a la versión de anuncios que ya está en producción desde el 14 dic 2026 (`mercado_vecinal.sql`).
1. Probar primero en una copia de la base: aplicar `supabase/migrations/mercado_vecinal_pedidos.sql` **después** de `mercado_vecinal.sql`.
2. La migración guarda la versión de anuncios: renombra sus tablas a `mercado_anuncios_v1` y `mercado_reportes_v1` (con sus datos) y cambia la política de fotos. Al aplicarla, las pantallas de anuncios dejan de funcionar, así que se aplica junto con la publicación de este cambio.
3. Los condominios con el módulo encendido (hoy Bosque de Ahuehuetes) ven la nueva versión en cuanto se publique.

## Piloto en Bosque de Ahuehuetes
Bosque ya tiene el módulo encendido, así que el piloto empieza al publicar este cambio. Antes conviene:
1. Decidir quién modera desde la administración.
2. Avisar a los vecinos (comunicado) y revisar que el reglamento interno o la asamblea permitan la venta entre vecinos.

## Pendiente antes de abrirlo a más condominios
- Abogado: reglas del mercado (`REGLAS_MERCADO` en `src/lib/mercado.ts`, hoy borrador), términos y aviso de privacidad (datos nuevos: datos bancarios del vendedor, historial de pedidos, fotos).
- Contador: si un mercado sin cobro ni comisión ya cuenta como plataforma de intermediación (artículo 18-J de la Ley del IVA).
- Actualizar en Panel maestro → Planes los puntos de cada plan para mencionar el Mercado vecinal en la landing.

## Cómo probar
1. En la copia de la base, encender el módulo en un condominio de prueba.
2. Con un residente: «Vender en el mercado» → pedir alta. Con el administrador: aprobar.
3. Con el vendedor: publicar un producto con foto. Con otro residente: hacer un pedido, ver el aviso, seguir los estados.
4. Probar ocultar un producto, pausar al vendedor (sus productos dejan de verse) y apagar el módulo (todo desaparece).
