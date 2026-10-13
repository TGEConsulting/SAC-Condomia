# SAC Condomia frente a CondoVive: qué nos falta

**Fuente y límites.** Lo que se sabe de CondoVive viene de fichas de terceros ([ComparaSoftware](https://www.comparasoftware.com/condovive), [App Store](https://apps.apple.com/mx/app/condovive/id1213122574), [MWM](https://mwm.ai/apps/condovive/1213122574)); no se encontró documentación oficial, precios ni la lista completa de módulos. Conviene confirmar con una demo de CondoVive. Las calificaciones de la app en tiendas son bajas (1.7 a 1.9 de 5), lo que sugiere que la experiencia de uso es un punto débil del competidor y una oportunidad. La evaluación de estética es sobre el diseño y el código; no se ha hecho una revisión visual con usuarios reales.

## Lo que CondoVive ofrece (según esas fichas) y cómo estamos

| Función de CondoVive | SAC Condomia |
|---|---|
| Registrar pagos, estados de cuenta, ingresos y egresos | Sí, con folios, recargos, condonación, presupuesto, aprobación del comité y reportes con Excel |
| Reportes automáticos | Parcial: reportes bajo demanda y automatización diaria de cuotas/recargos/recordatorios; falta enviar reportes por correo en automático |
| Áreas comunes y reservaciones | Sí |
| Avisos / noticias con confirmación de lectura | Sí (comunicados con confirmación) |
| Encuestas y votaciones | Encuestas con resultados; **faltan votaciones formales con quórum y actas** |
| Visitas con QR y app para guardias | Sí (rol vigilante con lectura de QR) |
| Tickets, quejas y sugerencias | Sí (incidencias y soporte) |
| **Emitir facturas** | **No** |
| **Residente envía comprobantes de pago** | **No** (hoy solo ve «Cómo pagar» y el administrador captura) |
| Varios condominios con una cuenta | Sí (varias inscripciones y panel maestro) |
| Marca propia (white label) | Parcial: logo del condominio; faltan colores y dominio propio |
| App en las tiendas | No: es una app web instalable (PWA) |

Ventajas que ya tenemos y no se vieron en CondoVive: notificaciones por app, push y WhatsApp (preparadas), directorio y morosidad por unidad con propietario, importación de históricos, cobro en línea por condominio (apagado por ahora), rondas, paquetería y retención de datos.

## Control administrativo: lo que falta, por prioridad

**Alta**
1. **Bitácora de auditoría:** quién creó, cambió, canceló o condonó qué y cuándo (pagos, cuotas, recargos, gastos). Hoy el administrador puede condonar recargos y capturar pagos sin un historial consultable.
2. **Comprobante de pago del residente** («avisar mi pago» con foto) y una cola de revisión para que el administrador la confirme y registre el pago.
3. **Recibos y estados de cuenta en PDF**, y envío mensual masivo por correo de los estados de cuenta.
4. **Conciliación bancaria:** cargar el estado de cuenta del banco y cruzarlo con los pagos registrados.
5. **Cierre de periodo:** bloquear un mes ya cerrado para que no se modifiquen sus cifras.

**Media**
6. **Permisos finos:** más de un tipo de usuario administrativo (capturista, contador de solo lectura, comité con firma).
7. **Facturación (CFDI)** a quien la solicite; depende de contratar un proveedor de timbrado.
8. **Asambleas y votaciones** con quórum, actas y un repositorio de documentos (reglamento, actas, contratos).
9. **Mantenimiento:** órdenes de trabajo, programación periódica, bitácora de activos y evaluación de proveedores.
10. **Reportes programados** por correo al comité (resumen mensual) y exportación a PDF.
11. **Panel consolidado** para administradoras con varios condominios.

**Baja:** app en las tiendas de Apple y Google; marca propia completa por condominio (colores y dominio).

## Estética amigable: lo que falta
- **Tono visual.** El estilo actual (bordes gruesos y sombras duras) es distintivo, pero en pantallas administrativas con muchas tablas puede sentirse duro y técnico. Probar una versión más suave (bordes finos, más espacio, color de acento por condominio) en las pantallas del administrador, y conservar la identidad en la página de inicio.
- **Panel de inicio del administrador** con indicadores y gráficas: cobrado vs pendiente del mes, morosidad, saldo en cuentas, pendientes por atender.
- **Primer uso:** lista de arranque guiada para un administrador nuevo (logo, unidades, cuentas, CLABE, invitaciones) y estados vacíos con una explicación y el siguiente paso.
- **Tablas:** búsqueda, filtros, orden y paginación en cuotas, unidades y directorio.
- **Lenguaje y ayuda:** mensajes de error y de éxito en lenguaje claro, ayuda contextual junto a los campos difíciles (CLABE, recargos, webhooks).
- **Seguridad al operar:** confirmación antes de acciones destructivas (hoy «Eliminar» contacto no pregunta).
- **Retroalimentación:** indicadores de carga y de guardado en botones y formularios.
- **Revisión de accesibilidad y de uso en celulares reales**, con residentes de prueba.
