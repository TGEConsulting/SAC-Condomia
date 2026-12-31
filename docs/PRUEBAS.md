# Lista de pruebas por rol · SAC Condomia

Sitio: https://tge-comunidad.vercel.app · Marca cada paso con ✅ o ❌ y anota qué viste. Al terminar, pásale a Claude los ❌.

## 0. Preparación

1. Entra con tu cuenta (superadmin y administradora de **Condominio Demo**) en https://tge-comunidad.vercel.app/login y elige Condominio Demo.
2. Ve a **Usuarios → Invitar usuario** y genera 4 códigos: `residente` (unidad `A-101`), `vigilante`, `comite` y `proveedor`. Cada fila trae un **enlace de registro** listo para abrir.
3. Necesitas 4 correos distintos. Con Gmail sirven alias de tu mismo buzón: `hyperactivo7+residente@gmail.com`, `+vigilante`, `+comite`, `+proveedor`.
4. Usa una ventana de incógnito (o un navegador distinto) por rol, para no cerrar tu sesión de administradora.
5. **Ojo con el correo de confirmación:** el envío de correos de Supabase tiene un límite bajo de mensajes por hora. Si no llegan, en Supabase → Authentication → Sign In / Providers → Email puedes desactivar «Confirm email» solo durante las pruebas (y volver a activarlo después).

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 0.1 | Abrir el enlace de registro del residente, llenar nombre, correo y contraseña | Cuenta creada; si pide confirmar, llega el correo | |
| 0.2 | Iniciar sesión con esa cuenta | Entra directo a la pantalla móvil del residente | |
| 0.3 | Repetir 0.1 y 0.2 para vigilante, comité y proveedor | Cada uno cae en su propia pantalla (`/vigilante`, `/comite`, `/proveedor`) | |
| 0.4 | Reusar un código ya usado en otro registro | La cuenta se crea pero sin condominio; en la selección aparece «sin inscripción» | |

## 1. Residente (en el celular si puedes)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 1.1 | **Inicio** | Cinco tarjetas: aviso, paquete, próximo pago, reservaciones, incidencia | |
| 1.2 | **Visitas → Avisar una visita** (fecha de hoy) | Aparece un pase con **QR y código** | |
| 1.3 | **Visitas → Avisar un paquete**, modo «puerta» y luego «llamar» | Se crean dos avisos con estado «esperado» | |
| 1.4 | **Reportar**: categoría, descripción y **foto** | Aparece en la lista con seguimiento de 5 pasos y la miniatura | |
| 1.5 | **Comunidad**: solicita una reservación | Queda «solicitada» | |
| 1.6 | **Perfil → Estado de cuenta** | Ves las cuotas de la unidad A-101 (no las de otras unidades) | |
| 1.7 | Buscar el botón «Pagar en línea» | **No debe aparecer** hasta cargar las llaves de Mercado Pago | |

## 2. Vigilante (en el celular, con cámara)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 2.1 | **Validar QR → Escanear con la cámara**, apuntando al QR de la pantalla del residente | Reconoce el código y muestra al visitante como «Válido» | |
| 2.2 | «Registrar entrada» | Mensaje de éxito; el residente ve «Ya ingresó» al recargar | |
| 2.3 | Escanear de nuevo el mismo QR | «Este pase ya fue utilizado» | |
| 2.4 | Capturar a mano un código inexistente | «Código no encontrado en este condominio» | |
| 2.5 | **Visita sin QR** (nombre y unidad) | Queda en la bitácora | |
| 2.6 | **Paquetes esperados**: contador, aviso del modo de cada uno | Modo «llamar» muestra «No contestó» | |
| 2.7 | «Registrar llegada» con **foto** del paquete | Pasa a «recibido»; el residente ve su foto | |
| 2.8 | «No contestó» en el paquete de modo llamar | Queda «no recibido» | |
| 2.9 | **Ronda**: iniciar, marcar los 5 puntos, 2 fotos, **firma con el dedo**, cerrar | La ronda queda cerrada | |
| 2.10 | **SOS** | Mensaje de alerta enviada | |
| 2.11 | **Bitácora** | Aparecen visitas, paquetes, ronda y SOS | |

## 3. Administradora (tú)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 3.1 | **Resumen** | La alerta SOS aparece; los indicadores se actualizan | |
| 3.2 | **Visitas** y **Paquetería** | Ves el ingreso del visitante y la foto del paquete | |
| 3.3 | **Rondas** | Ves los puntos, las 2 fotos y la firma | |
| 3.4 | **Incidencias** → asignar proveedor | El proveedor de prueba aparece en el selector; queda «asignada» | |
| 3.5 | **Comunicados**: publica uno con «confirmación de lectura» | El residente lo ve y puede confirmarlo | |
| 3.6 | **Reservaciones**: aprueba la solicitud | El residente la ve «aprobada» | |
| 3.7 | **Cobranza**: «Registrar pago» en una cuota | Queda «pagada» con folio; el residente la ve pagada | |
| 3.8 | **Cobranza → Cobranza automatizada**: guardar reglas y «Ejecutar ahora» | Historial con recordatorios **pendientes de envío** (el correo aún no está configurado) | |
| 3.9 | **Cobranza**: envía un gasto al comité | Aparece en el comité | |

## 4. Proveedor

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 4.1 | Ver «Órdenes asignadas» | Solo la incidencia que le asignaste, ninguna otra | |
| 4.2 | «Aceptar y comenzar» | Pasa a «en proceso» | |
| 4.3 | Nota de evidencia + **foto** → «Subir evidencia y completar» | Pasa a resuelta; tú ves la evidencia y la foto en Incidencias | |

## 5. Comité

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 5.1 | Indicadores financieros | Cobrado, en mora, gasto aprobado y balance con cifras | |
| 5.2 | Aprobar un gasto y rechazar otro | Cambian de estado y salen de pendientes | |
| 5.3 | Crear una **encuesta** | El residente puede votar una sola vez; el comité ve los porcentajes | |
| 5.4 | Actividad del personal | Aparecen las rondas y registros del vigilante | |

## 6. Seguridad y generales

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 6.1 | Con la cuenta de residente, abrir `/admin` en la barra de direcciones | Te regresa a tu pantalla de residente | |
| 6.2 | Con el residente, abrir `/maestro` | Te regresa a tu pantalla | |
| 6.3 | Sin sesión, abrir `/residente` | Te manda a `/login` | |
| 6.4 | «¿Olvidaste tu contraseña?» con un correo de prueba | Llega el enlace y lleva a la pantalla de nueva contraseña | |
| 6.5 | Botón de modo oscuro en cada pantalla | Cambia y recuerda la elección | |
| 6.6 | «Cambiar condominio» (cuenta con dos inscripciones: la tuya) | Muestra la lista y cambia de condominio | |

## 7. Panel maestro y landing (tú)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 7.1 | `/maestro` → **Planes**: cambia un precio | Se refleja en la landing al recargar | |
| 7.2 | Landing: envía el formulario «Solicitar demostración» | Mensaje de gracias; aparece en **Demostraciones** | |
| 7.3 | `/maestro` → suspender un condominio de prueba | Sus usuarios ya no pueden entrar; «Reactivar» lo devuelve | |
| 7.4 | Landing en el celular | Fondo animado, menú legible, sin scroll horizontal | |
| 7.5 | Instalar la app desde el navegador del teléfono («Agregar a la pantalla de inicio») | Se instala con el icono del logo | |

## 7b. Finanzas (administrador y comité)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| F.1 | **Unidades**: pega una lista `1; 1850` … y guarda | Las unidades aparecen con su cuota; arriba se ve el total mensual esperado | |
| F.2 | **Cobranza → Generar las cuotas de un mes** | Se crean tantas cuotas como unidades; repetirlo no duplica | |
| F.3 | Abrir una cuota → **Registrar un pago parcial** | Queda «Parcial», con folio `R-2026-…` y el saldo correcto | |
| F.4 | Registrar el resto | Pasa a «Pagada»; no deja registrar más de lo que falta | |
| F.5 | Recargos: configura 5 % con 0 días de gracia y pulsa **Aplicar recargos** en una cuota vencida | Se suma el recargo; repetir no lo duplica | |
| F.6 | **Gastos**: registra uno con categoría y foto del comprobante | Queda pendiente; como comité lo apruebas y aparece en los reportes | |
| F.7 | Revisa el reporte antes de que el comité apruebe el gasto | No cuenta hasta que el comité lo aprueba | |
| F.8 | **Finanzas**: estado financiero del año | Ingresos, gastos fijos y variables, flujo, saldo y resumen bancario | |
| F.9 | **Descargar Excel** | Archivo con 5 hojas; los totales coinciden con la pantalla | |
| F.10 | **Gastos → Importar**: sube un Excel con «Solo validar» marcado y luego sin marcar | Primero solo informa; después importa y no duplica al repetir | |
| F.11 | Cobranza → número de unidad → **Estado de cuenta** e Imprimir | Se ve limpio, sin menú | |

## 8. Al terminar: limpieza

1. En **Panel maestro → Inscripciones**, revoca las inscripciones de las cuentas de prueba.
2. En Supabase → Authentication → Users, borra esos usuarios.
3. Si desactivaste «Confirm email», vuelve a activarlo.
4. Anota los ❌ y pásaselos a Claude.

## 7c. Automatización y morosidad por unidad

| # | Qué hacer | Resultado esperado | ✓ |
|---|---|---|---|
| G.1 | **Finanzas → Morosidad por unidad** | Lista de unidades con saldo vencido, total, recargos, días de atraso y último pago; el comité también la ve | |
| G.2 | **Descargar Excel** | Hay una hoja «Morosidad por unidad» con los mismos números | |
| G.3 | **Cobranza → Recordatorios y recargos**: activa las 3 opciones, guarda y pulsa «Ejecutar automatización ahora» | La bitácora muestra lo generado; repetirlo no duplica | |
| G.4 | **Finanzas → Cuentas**: captura CLABE y marca «Mostrar a residentes»; entra como residente | Aparece «Cómo pagar» con la CLABE y la unidad como concepto | |

| G.5 | Cobranza → una cuota con recargo → **Registrar un pago** | Obliga a elegir «Cobrar» o «Cancelar (condonar) el recargo»; al condonar, la cuota queda en $0 de recargo, el pago anota «Recargo condonado» y la automatización no lo vuelve a poner | |

## 7d. Control administrativo (H)

| # | Qué hacer | Resultado esperado | ✓ |
|---|---|---|---|
| H.1 | Cambia la cuota de una unidad y registra un pago; abre **Bitácora** | Aparecen los dos movimientos con tu nombre y el detalle del cambio | |
| H.2 | **Finanzas → Cierres**: cierra un mes pasado e intenta registrar un gasto con fecha de ese mes | Lo rechaza con el mensaje de periodo cerrado; reabrir pide motivo | |
| H.3 | Como residente: **Perfil → Avisar mi pago** con una foto; como administrador: **Avisos de pago** → confirmar | Se registra el pago con folio y el residente recibe la notificación | |
| H.4 | Abre un recibo desde el folio de un pago e imprímelo | Se ve limpio, con logo y sin menú | |
| H.5 | **Cobranza → Estados de cuenta**: envía un lote a tu correo de prueba (deja solo un contacto con tu correo) | Llega el estado de cuenta con la CLABE; repetirlo no lo duplica | |
| H.6 | **Finanzas → Conciliación**: carga un estado de cuenta CSV/Excel de tu banco | Los depósitos con pago registrado salen como «Sugerido»; conciliar los mueve a «Conciliados» | |
| H.7 | Invita a una persona con el rol **Contador** | Solo ve finanzas y bitácora; no puede registrar ni editar | |
| H.8 | **Asambleas**: crea una con un punto que se vota, inicia, confirma asistencia como residente y vota | Se ve el quórum y el voto; al cerrar la votación aparece el resultado | |
| H.8b | **Asamblea con videoconferencia** (con el módulo encendido en Demo): marca «Con videoconferencia», ábrela, entra desde otro celular como residente, pide la palabra y vota | La boleta aparece sin salir de la llamada; se ve y se oye en los dos equipos | |
| H.9 | **Mantenimiento**: programa un mantenimiento con fecha de hoy | Al día siguiente (6:10 am) aparece su orden de trabajo | |
| H.10 | **Reporte mensual → Enviarme una vista previa** | Llega el resumen del mes anterior a tu correo | |

| H.11 | Como vigilante: **Proveedores → Dar de alta** a un proveedor; como administrador: **Proveedores → Aprobar** | Queda «por aprobar» y tras aprobarlo el vigilante puede registrar su entrada; aparece en la bitácora de visitas | |
| H.12 | Registra la entrada de un proveedor fuera de su horario | Pide marcar la excepción; sin ella lo rechaza | |

| H.13 | Residente: genera un pase y pulsa **Compartir pase** (y abre el enlace en una ventana sin sesión) | Se ve el QR, el nombre y la fecha, sin datos de la unidad | |
| H.14 | Vigilante: **Validar QR** | Lista las visitas de hoy; «Registrar entrada» pide foto de la placa opcional y la visita queda como ingresada | |
| H.15 | Vigilante: **Paquetes → Registrar un paquete que llegó** con 2 unidades | Avisa a los residentes con cuenta y marca las unidades sin residente | |
