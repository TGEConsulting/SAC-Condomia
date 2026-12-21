# Pendientes · SAC Condomia

Producción: https://condomia.mx · Código: GitHub `TGEConsulting/SAC-Condomia` (rama `main`) · Base de datos: Supabase `pqwrcvhavonrjhjapiil` · Publicar: `npx vercel deploy --prod` desde la raíz del repositorio.

> **Revisado el 20 de diciembre de 2026** contra la base de datos, las variables de Vercel y el sitio publicado. Lo que dice «por confirmar» no se pudo comprobar desde aquí (configuración del panel de Supabase o de Vercel).

## Te toca a ti esta semana

- [ ] **Cuentas sin confirmar:** las casas 18, 32, 56 y 69 crearon su cuenta en octubre y noviembre y nunca abrieron el enlace. Pídeles que inicien sesión, pidan ahí que se les reenvíe la confirmación y revisen spam. (Las otras 2 cuentas sin confirmar son un correo mal escrito que ya tiene otra cuenta y una cuenta de prueba.)
- [ ] **Reglamento de la Palapa:** subir el PDF en Documentos (categoría Reglamento, visible para residentes) y elegirlo en Configuración → Lugares para reservar → «Reglamento que se firma al apartar». Hasta entonces nadie firma de enterado.
- [ ] **Mercado vecinal:** está publicado pero apagado en todos los condominios y no está en ningún plan (solo Empresarial). Se prende en Panel maestro → ficha del condominio.
- [ ] **Gasto de jardinería (factura F 191):** aprobarlo en Gastos si no se ha hecho.
- [ ] **Respaldos (tablas `zz_`):** hay 9 tablas de respaldo de las cargas de octubre y noviembre (`zz_cuotas_respaldo_091126`, `zz_abonos_respaldo_091126`, etc.). Dos ya están vacías. Decidir si se borran cuando confirmes que la morosidad está bien.

## Necesitan a alguien de fuera

- [ ] **Revisión legal** del aviso de privacidad (`/privacidad`) y de los términos (`/terminos`): razón social, domicilio, jurisdicción, política de cobro y límite de responsabilidad. Resumen para quien lo revise: [REVISION_LEGAL.md](REVISION_LEGAL.md).
- [ ] **Plazos de retención:** ya están **activos** (fotos 90 días, bitácoras de visitas/paquetes/rondas/SOS 90 días, recordatorios 365 días, demostraciones 730 días) y corren a diario. Confirmarlos con el asesor legal; si cambian, se ajustan en Panel maestro → Retención.
- [ ] **Respaldos de la base:** pasar Supabase a plan Pro (respaldos diarios) o hacer un respaldo manual semanal. Ver [SEGURIDAD_Y_RESPALDOS.md](SEGURIDAD_Y_RESPALDOS.md). *Por confirmar el plan actual.*
- [ ] **WhatsApp:** las variables (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, plantillas de SOS y recordatorio, `WHATSAPP_SOS_NUMEROS`) ya están en Vercel. Falta comprobar que Meta aprobó las plantillas y que un mensaje llega de verdad ([NOTIFICACIONES.md](NOTIFICACIONES.md)).
- [ ] **Pago en línea:** hoy no se cobra en línea; el residente transfiere y avisa su pago. Mercado Pago está apagado y sin llaves; existe `STRIPE_SECRET_KEY` en Vercel. Decidir si se activa alguno ([PAGOS_EN_LINEA.md](PAGOS_EN_LINEA.md)).

## Antes de vender a otros condominios

- [ ] Confirmar planes y precios (hoy: Básico $450, Esencial $900, Pro $1,200, Premium $1,500 al mes + IVA; Empresarial a cotizar).
- [ ] Respaldar o cambiar las cifras de la página de inicio («148 unidades promedio», «−60 % tiempo de registro», «24/7»), en `src/app/(publico)/contenido.ts`.
- [ ] Cargar testimonios reales (la sección se oculta mientras no haya).
- [ ] Cobranza del servicio a las administraciones, con cuentas propias de Condomia (no construido).
- [ ] Decidir qué hacer con los datos «(demo)» de Condominio Demo.

## Pruebas pendientes con sesión real

Las pantallas se compilan y publican, pero varias no se han usado todavía con una cuenta real:

- [ ] Rol proveedor y rol comité completos ([PRUEBAS.md](PRUEBAS.md), secciones 7b, 7c, G y H).
- [ ] Cámara para QR, subida de fotos y firma en un teléfono.
- [ ] Ventanas emergentes con teclado (Tab y Escape) y títulos de página.
- [ ] Código de invitación desde `condomia.mx/invitacion` y botón «Tengo un código de invitación» en Cuenta del residente. *(El 19 dic un residente ya canjeó su código de administrador.)*
- [ ] Mercado vecinal (publicar, reportar, ocultar) y reservación de la Palapa con firma de reglamento.

## Configuración por confirmar en Supabase

- [ ] Protección contra contraseñas filtradas (el asesor de seguridad la marcaba desactivada).
- [ ] Plantillas de correo en español ([PLANTILLAS_CORREO.md](PLANTILLAS_CORREO.md)).

## Hecho desde la última revisión

- [x] **Correo:** Resend está configurado (`RESEND_API_KEY`, `RESEND_FROM`, dominio `condomia.mx` con DKIM) y los correos de confirmación de Supabase llegan en minutos a cuentas de Gmail ajenas al equipo, así que el SMTP propio funciona. Las 4 cuentas nuevas de la semana del 15 dic se confirmaron en menos de 3 minutos.
- [x] **Registro con un correo que ya tiene cuenta (19 dic):** antes decía «Te enviamos un enlace» aunque Supabase no manda nada; ahora indica iniciar sesión y dónde agregar el código.
- [x] **Código GitHub:** el repositorio `TGEConsulting/SAC-Condomia` está al día; las migraciones están en `supabase/migrations`.
- [x] `CRON_SECRET` y `SUPABASE_SERVICE_ROLE_KEY` cargadas en Vercel; la retención corrió el 20 dic.
- [x] Registro e invitaciones abiertos con dominio `condomia.mx` (los enlaces de confirmación regresan a `condomia.mx/login`).
- [x] Cuenta Bancomer de Bosque con banco, titular y CLABE, marcada para recibir pagos (aparece en «Cómo pagar»).
- [x] Reporte mensual a la mesa directiva activo (último envío: 1 dic).
- [x] El aviso firmable de Bosque ya no menciona CondoVive; lo han firmado 53 personas.
- [x] Auditoría de diseño (dic): hallazgos urgentes y altos corregidos ([AUDITORIA_DISENO.md](AUDITORIA_DISENO.md)); quedan los de prioridad media y baja.

---

# Historial

Notas de cargas y decisiones anteriores. Las casillas que siguen abiertas aquí ya están resumidas arriba o quedaron superadas.


## Envío de recordatorios de cobranza

- [x] **Configurar correo con Resend** (hecho; ver arriba)
  - Crear una cuenta en [resend.com](https://resend.com) y verificar el dominio de TGE.
  - Cargar `RESEND_API_KEY` y `RESEND_FROM` en las variables de entorno del proyecto `tge-comunidad` en Vercel (Production) y volver a publicar. Claude no maneja llaves.
  - Hasta entonces los recordatorios quedan como «pendiente de envío». Sin un dominio verificado, Resend solo permite enviar correos a quien creó la cuenta.
- [ ] **Conectar WhatsApp** y **notificaciones en la app**: aún no están integrados. Los recordatorios con esos canales quedan pendientes de envío. Falta elegir proveedor.

## Correos de acceso (Supabase)

- [x] **Configurar SMTP propio en Supabase** (hecho: los correos de confirmación llegan). El servicio de correo incluido permite muy pocos mensajes por hora y solo entrega a miembros del equipo; con eso fallan los registros (`over_email_send_rate_limit`) y los correos de recuperar contraseña. Se resuelve con la misma cuenta de Resend de la sección anterior: Supabase → Authentication → Emails → SMTP Settings (host `smtp.resend.com`, usuario `resend`, contraseña = la llave de Resend).
  - **No sirve usar `tge.consulting@outlook.com` por SMTP de Outlook:** Microsoft retiró el acceso con usuario y contraseña (también con contraseña de aplicación) y Supabase solo soporta ese método.
  - **Opción recomendada:** Resend con un dominio propio de TGE verificado (envía desde `no-responder@tudominio.mx`).
  - **Opción rápida sin dominio:** Brevo (gratis, 300 correos al día), verificando `tge.consulting@outlook.com` como remitente; SMTP `smtp-relay.brevo.com`, puerto 587. Los correos pueden caer en spam con un remitente @outlook.com.
- [x] (Ya no aplica) Mientras tanto, para pruebas: desactivar «Confirm email» en Authentication → Providers → Email y volver a activarlo al terminar.

## Pagos (por ahora solo transferencia y registro manual; el cobro en línea está apagado, ver PAGOS_EN_LINEA.md)

La aplicación **no** cobra en línea: el residente transfiere y el administrador captura el pago. El código de Mercado Pago quedó publicado pero apagado y sin botón visible; no hace falta configurarlo. La cuenta Bancomer de Bosque ya tiene banco, titular y CLABE y aparece en «Cómo pagar».

### (Opcional, ya no se usa) Mercado Pago

Proveedor elegido: **Mercado Pago** (Checkout Pro). La integración ya está publicada pero **apagada** hasta cargar las llaves; mientras tanto el administrador registra los pagos a mano.

- [ ] **Crear la aplicación en Mercado Pago** (te toca a ti): en [Mercado Pago Developers](https://www.mercadopago.com.mx/developers) crear una aplicación de «Checkout Pro». Empezar con las **credenciales de prueba** y usuarios de prueba.
- [ ] **Cargar en Vercel** (proyecto `tge-comunidad`, Production) y volver a publicar:
  - `MP_ACCESS_TOKEN`: token de acceso de la aplicación (de prueba al inicio).
  - `SUPABASE_SERVICE_ROLE_KEY`: llave de servicio, en Supabase → Project Settings → API. Es secreta: solo va en Vercel, nunca en el código ni en el navegador.
  - `MP_WEBHOOK_SECRET` (recomendada): clave secreta de los avisos, en Mercado Pago → Webhooks.
- [ ] **Configurar el aviso (webhook)** en Mercado Pago apuntando a `https://condomia.mx/api/mercadopago/webhook`, con el evento «Pagos».
- [ ] **Probar un pago de punta a punta** con tarjetas y usuarios de prueba: el botón «Pagar en línea» del residente, el regreso a la app y que la cuota quede «pagada» con folio `MP-…`. **Esto no se ha podido probar sin llaves.**
- [ ] **Pasar a producción**: reemplazar el token de prueba por el real después de la prueba y de que Mercado Pago apruebe la cuenta.
- [ ] Definir con TGE cómo se concilian y reembolsan los pagos (hoy un reembolso marca el pago como «revisar» y no cambia la cuota).

## Finanzas (nuevo, 12 oct)

- [ ] **Definir las reglas reales con el comité:** cuota igual para todas las unidades o por coeficiente (indiviso), y si habrá **recargos por mora** (porcentaje o monto fijo, días de gracia). En Bosque de Ahuehuetes ya quedó configurado: cuota de $950 y recargo de $200 una sola vez a los 30 días de vencida (falta pulsar «Aplicar recargos» cuando haya cuotas reales vencidas). En los demás condominios sigue en «sin recargo».
- [ ] **Capturar las unidades y sus cuotas** de cada condominio en Administración → Unidades, y las **cuentas** con su saldo inicial en Finanzas → Cuentas, para que el saldo del reporte cuadre.
- [x] **Demostración con datos reales (12 oct):** en Bosque de Ahuehuetes se cargaron los 311 gastos, los 48 ingresos mensuales, las 3 cuentas (Scotiabank, Bancomer, caja chica) y 15 traspasos que reproducen el resumen bancario. El estado financiero coincide con el control original en ingresos, gastos, flujo y saldo de los 25 meses; la única diferencia es de $0.24 desde diciembre de 2025 y viene del propio archivo original (su base de gastos suma $0.24 menos que su estado financiero). También se cargó el histórico de morosidad (26 meses, de su hoja «Morosidad Total», más el saldo de la administración anterior) y se configuró Bosque con 95 unidades de $950 y las 95 cuotas de octubre de 2026 ($90,250). Las cuotas y pagos de ejemplo anteriores se retiraron para no mezclarse con los datos reales; los meses con histórico capturado usan esos totales y no las cuotas.
- [ ] **Migrar el historial** de un condominio real: gastos con Gastos → «Importar gastos desde Excel» (el formato de la base de gastos se probó con 311 registros reales, sin errores). Los ingresos y la morosidad históricos no se importan: el reporte parte de lo capturado en el sistema.
- [ ] Probar con un administrador real: generar las cuotas de un mes, registrar un pago parcial y otro completo, aplicar recargos, registrar un gasto, aprobarlo como comité y descargar el Excel (ver `PRUEBAS.md`, sección 7b).
- [ ] Mejoras futuras: comprobantes en PDF (hoy solo foto), generación automática mensual de cuotas, conciliación contra estado de cuenta bancario, recibo de pago imprimible.

## Retención de datos y respaldos

- [ ] **Confirmar los plazos de conservación** con asesor legal. *(20 dic: ya están activos; ver arriba.)*
- [x] Para que la retención corra a diario: cargar en Vercel `CRON_SECRET` (una cadena larga aleatoria) y `SUPABASE_SERVICE_ROLE_KEY`, y volver a publicar.
- [x] **Subir el código a GitHub** (hecho; las migraciones están en `supabase/migrations`).
- [ ] **Respaldos:** pasar Supabase a Pro, o hacer un respaldo manual semanal. Ver [SEGURIDAD_Y_RESPALDOS.md](SEGURIDAD_Y_RESPALDOS.md).

## Legal

- [ ] **Revisión legal del aviso de privacidad** (`/privacidad`). Resumen técnico para quien lo revise: [REVISION_LEGAL.md](REVISION_LEGAL.md). Faltan razón social, domicilio y plazos definitivos.
- [ ] **Términos y condiciones** (`/terminos`): hay un borrador. Falta revisión legal, razón social, domicilio, jurisdicción, política de cobro y límite de responsabilidad.

## Antes de operar con clientes reales

- [ ] Confirmar planes y precios en el Panel maestro → Planes (los actuales son los del prototipo).
- [ ] Confirmar que TGE puede respaldar las cifras de la landing («148 unidades promedio», «−60 % tiempo de registro», «24/7», «1 día para operar»); hoy se muestran sin etiqueta de ejemplo. Se editan en `contenido.ts`.
- [ ] Cargar testimonios reales en `contenido.ts` (la sección se oculta mientras no haya).
- [ ] Decidir qué hacer con los datos «(demo)» de Condominio Demo **y con los 311 gastos reales importados en Bosque de Ahuehuetes** (12 oct, $2,256,835.49, julio 2024 a agosto 2026, marcados como «importado»). Son información financiera real y la ve el administrador y el comité de Bosque. Para retirarlos: borrar los gastos con `origen = 'importacion'` de ese condominio.
- [ ] Decidir qué hacer con los datos «(demo)» de Condominio Demo.
- [ ] Verificar en Supabase: Site URL y Redirect URLs con `https://condomia.mx/**`, y la protección contra contraseñas filtradas (el asesor de seguridad aún la marca como desactivada).
- [ ] **Pruebas de proveedor y comité** (omitidas el 11 oct, por hacer): código de proveedor para Bosque `D943C810B95C` (vence el 18 oct, de un solo uso; generar otro si vence), asignar una incidencia, aceptar y completar la orden, aprobar y rechazar gastos, votar y ver resultados de la encuesta. Ya probados con éxito: residente, vigilante (validar pase de un solo uso, SOS), registro e invitaciones.
- [ ] Probar con cuentas reales cada rol (residente, vigilante, comité, proveedor) y un registro por invitación desde producción.
- [ ] Probar en un teléfono la cámara para QR y la subida de fotos y firma. **Estado:** la subida de fotos falló en la primera prueba (11 oct) sin dejar rastro en Supabase; el 11 oct se hizo la subida más tolerante y con «Detalle técnico» en pantalla. Falta repetir la prueba: paquete con foto (vigilante), incidencia con foto (residente), ronda con 2 fotos y firma, evidencia del proveedor.

## Automatización de finanzas (nueva)

Se activa por condominio en **Cobranza → Recordatorios y recargos → Automatización diaria** (viene apagada). Cada día a las 6:00 (hora de México) la base de datos (pg_cron) puede: generar las cuotas del mes (desde el día elegido, solo si ese mes aún no tiene), aplicar los recargos y generar los recordatorios. A las 7:00 una tarea de Vercel manda los correos pendientes.

- [ ] **Activar** la automatización en Bosque de Ahuehuetes cuando quieras que corra sola (hoy está apagada).
- [x] Para el envío de correos: `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` y Resend (ver arriba). Sin eso, las cuotas y recargos sí corren; los recordatorios quedan «pendiente de envío».
- [ ] Probar con la bitácora (botón «Ejecutar automatización ahora»): debe registrar cuántas cuotas/recargos/recordatorios generó, y repetirlo no debe duplicar nada.

## Morosidad detallada (carga de agosto de 2026)

Se cargó la lista «Morosidad detallada ahuehuetes agosto26» de la mesa directiva: 88 unidades, 393 cuotas, $709,344.85 de cargos + $38,200.00 de recargos = **$747,544.85** (cuadra con el total del archivo) y los nombres de los propietarios. Estas cuotas están marcadas como importadas: conservan el recargo de tu lista, **no** se les recalcula el recargo automático ni generan recordatorios, y no alteran el resumen mensual de morosidad (que sigue usando tus totales históricos).

- [ ] Septiembre de 2026 no está en la lista (el archivo es de agosto) ni se generó en el sistema: si hay saldos de septiembre, hay que cargarlos.
- [ ] Del 1 al 95 solo faltan propietario en las unidades sin adeudo (9, 39, 42, 45, 49, 53, 92 y otras que estén al corriente): captúralos en Unidades cuando quieras.
- [ ] A partir de ahora, cuando un pago se registre, el saldo baja solo; el reporte mensual sale de **Finanzas → Morosidad por unidad / Morosidad detallada** y del Excel (hojas «Morosidad por unidad» y «Morosidad detallada»).

## Directorio

Se cargó el «Directorio.xlsx»: 112 contactos (109 propietarios y 3 residentes) de las 95 unidades, con correo y teléfonos, en **Unidades → Directorio** (solo lo ve el administrador). Con eso se completaron los 7 propietarios que faltaban. Pendiente: 15 unidades sin correo, y decidir cuándo enviar las invitaciones para que los residentes creen su cuenta.

## Invitaciones a propietarios

En **Unidades → Directorio → Invitar por correo** el administrador envía las invitaciones de 25 en 25 (casilla de confirmación obligatoria). Cada propietario con correo válido recibe un correo con un enlace por unidad para crear su cuenta, vigente 30 días; al enviarse queda marcado «Invitado». Se omite el correo del propio administrador y los correos con formato dudoso (p. ej. `s@gmail.com`). Requiere `RESEND_API_KEY` y `RESEND_FROM` en Vercel (ya cargados).

## Logo del condominio e ícono

- **Admin → Configuración** permite subir el logo del condominio (PNG, JPG o WebP, hasta 1 MB). Se muestra en el menú del administrador, en la app del residente y en el estado de cuenta impreso. No aparece todavía en los correos.
- El ícono de la pestaña y de la pantalla de inicio es el logo de SAC Condomia (edificio con hoja); se quitó el ícono por defecto de Next.js. Si tienes un ícono distinto, pásalo y lo cambio.

## Actualización de septiembre de 2026 (BD información financiera)

- **Gastos:** se compararon mes por mes los de julio de 2024 a agosto de 2026 contra el archivo nuevo: coinciden en número y monto. Se agregaron los 17 gastos de septiembre ($133,138.67), aprobados y asignados a Bancomer, como los demás importados.
- **Morosidad histórica:** se actualizó con la hoja «Morosidad Total» (21 meses cambiaron por pagos posteriores) y se agregó septiembre de 2026 ($93,186.32 facturado, $70,327.19 cobrado, 24.5 % de morosidad). Los totales cuadran con el archivo: $2,785,265.03 / $2,214,579.77 / $570,685.26 pendiente.
- [ ] El archivo nuevo ya no trae la hoja «Financieros x mes», así que **no hay ingresos ni saldos bancarios de septiembre**. Hasta cargarlos, el estado financiero de septiembre muestra solo gastos. Pasar los ingresos y los saldos de las cuentas al cierre de septiembre.

## Antes de abrir a los residentes (13 oct 2026)

**Bloquean la invitación**
- [x] Supabase → Authentication → URL Configuration: Site URL `https://condomia.mx` y Redirect URLs con `https://condomia.mx/**`.
- [ ] Pegar en Supabase las plantillas de correo en español (`docs/PLANTILLAS_CORREO.md`).
- [x] «Allow new users to sign up» activo y «Confirm email» encendido.
- [ ] Pruebas con cuentas reales (`docs/PRUEBAS.md`, 7b, 7c y G): fotos y cámara, rol proveedor y rol comité.
- [ ] Supabase plan Pro (respaldos diarios).

**Importantes, no impiden invitar**
- [ ] Revisión legal del aviso de privacidad y los términos (cambió el nombre, los pagos y los contactos).
- [ ] Septiembre: ingresos y saldos bancarios, y la morosidad detallada por unidad. Con eso, reactivar los recargos automáticos (hoy pausados).
- [x] Activar los plazos de retención de datos (activos; falta confirmación legal, ver arriba).
- [x] Subir el código a GitHub.
- [ ] Cobranza del superadmin: cobrar el servicio SAC Condomia a las administraciones, con cuentas propias de Condomia (no construido).
- [ ] WhatsApp y push: construidos y apagados; faltan llaves y plantilla de Meta (`docs/NOTIFICACIONES.md`).

## Brecha frente a CondoVive

Detalle y fuentes en `docs/COMPARATIVO_CONDOVIVE.md`.

- [ ] **Control administrativo (alta):** bitácora de auditoría; comprobante de pago del residente con cola de revisión; recibos y estados de cuenta en PDF con envío mensual masivo; conciliación bancaria; cierre de periodo.
- [ ] **Control administrativo (media):** permisos finos por tipo de usuario; facturación CFDI; asambleas, votaciones con quórum y repositorio de documentos; órdenes de mantenimiento; reportes programados por correo; panel consolidado para administradoras.
- [ ] **Estética amigable:** versión más suave del diseño en las pantallas del administrador; panel de inicio con indicadores y gráficas; lista de arranque guiada y estados vacíos; búsqueda, filtros y paginación en tablas; mensajes y ayudas en lenguaje claro; confirmación antes de eliminar; indicadores de carga; revisión de accesibilidad y pruebas en celulares.

### Estética amigable: avance (13 oct 2026)
- [x] Tema suave en el panel del administrador (bordes finos, esquinas redondeadas, sombras ligeras).
- [x] Panel de inicio con cobrado del mes, vencido, morosidad y saldo en cuentas; «Para atender hoy» con acceso directo; lista «Para empezar» para un administrador nuevo.
- [x] Buscador en Unidades y Directorio; confirmación antes de eliminar o cancelar; botones que muestran «Guardando…».
- [ ] Pendiente: aplicar el tema suave a las pantallas del comité, búsqueda/filtros/paginación en el resto de tablas, ayudas junto a campos difíciles (CLABE, recargos), estados vacíos con ilustración, revisión de accesibilidad y pruebas en celulares reales.
- [ ] **Revisar visualmente** el panel con sesión de administrador: las pantallas nuevas se compilaron pero no se vieron en un navegador.

### Control administrativo: construido (13 oct 2026, sin facturación CFDI)
- [x] **Bitácora de cambios** (Admin → Bitácora; también la ven comité y contador): quién creó, modificó o eliminó pagos, cuotas, recargos condonados, gastos, unidades, cuentas y reglas.
- [x] **Cierre de periodos** (Finanzas → Cierres de periodo): un mes cerrado no admite cambios a pagos, gastos, ingresos ni traspasos; reabrir pide motivo y queda en la bitácora.
- [x] **Avisos de pago**: el residente avisa su transferencia con comprobante (Perfil → Avisar mi pago); el administrador confirma o rechaza en Cobranza → Avisos de pago y el pago se registra con folio.
- [x] **Recibos imprimibles** por folio y **estados de cuenta por correo** (Cobranza → Estados de cuenta), de 25 en 25 y sin repetir en el mes. Para PDF se usa Imprimir del navegador.
- [x] **Conciliación bancaria** (Finanzas → Conciliación): se carga el estado de cuenta del banco (CSV o Excel .xlsx) y se cruza cada movimiento con pagos, ingresos y gastos.
- [x] **Rol de contador** (solo lectura de finanzas y bitácora, sin datos personales ni edición).
- [x] **Asambleas y votaciones** (quórum por unidad, un voto por unidad, asistencia por app o en persona, resumen imprimible) y **Documentos** (reglamento, actas, contratos; visibles o no para residentes).
- [x] **Mantenimiento**: órdenes de trabajo, mantenimientos programados que generan su orden solos, activos y evaluación de proveedores.
- [x] **Reporte mensual por correo** a la mesa directiva (Admin → Reporte mensual): el día 1 de cada mes.
- [x] **Panel consolidado** «Mis condominios» para quien administra varios.
- [ ] Probar todo con cuentas reales (nada de esto se ha visto en un navegador): PRUEBAS.md, sección H.
- [ ] Activar y revisar el reporte mensual (agregar los correos de la mesa directiva) y definir quién será contador.
- [ ] Facturación CFDI: omitida por decisión.

### Septiembre de 2026: ingresos y saldos cargados (13 oct)
- Se validó el archivo actualizado de la mesa directiva: las 2,666 celdas de «Financieros x mes» hasta agosto no cambiaron respecto de lo ya cargado. Se cargaron los **ingresos de septiembre**: mantenimiento $83,987.54, fondo de reserva $39,705.70 y pago no identificado $950.00 (total $124,643.24, en Bancomer). Saldo en el sistema al cierre de septiembre: $79,412.67 (el archivo dice $79,412.43; la diferencia de $0.24 viene del propio libro desde diciembre de 2025).
- ⚠ La hoja **«Aux. gastos» del archivo nuevo está dañada**: faltan los gastos de enero a septiembre de 2025 y los de 2026 aparecen repetidos (92 filas duplicadas, fuera de orden). **No usarla para importar.** Los gastos cargados en el sistema siguen coincidiendo con las tablas dinámicas («Gasto 2024», «Gastos 2025», «Gastos 2026»). Conviene corregir esa hoja en el libro.
- [ ] Las cuotas de septiembre (95) siguen abiertas en el sistema aunque ya hay ingresos de septiembre; se corrigen con la lista de morosidad detallada de septiembre.

### Morosidad sin recargos (13 oct 2026)
La mesa directiva cambió su criterio: la hoja «Morosidad Total» ahora mide las cuotas **sin recargos** (95 unidades × cuota base: $850 en 2024 y $950 desde 2025). Se actualizó el histórico de 27 meses (lo cobrado no cambió) y el reporte de morosidad por mes ahora se calcula sin recargos también para los meses nuevos. Totales: $2,739,981.65 de cuotas, $2,214,579.77 cobradas, $525,401.88 pendientes (19.2 %). Los recargos se siguen mostrando en la morosidad por unidad y en la lista detallada.

### Proveedores autorizados (13 oct 2026)
Catálogo de proveedores que pueden entrar: nombre, empresa, servicio, teléfono, identificación, unidades que atiende y días y horario permitidos. **Administrador** (Admin → Proveedores) los da de alta ya autorizados; el **vigilante** (Proveedores → Dar de alta) los registra «por aprobar» y el administrador los aprueba. El vigilante registra la entrada con un toque; fuera de horario o de sus unidades solo pasa como «excepción» confirmada, y todo queda en la bitácora de visitas. Un proveedor por aprobar no puede registrarse como autorizado; se usa Visita sin QR. Pendiente: foto del proveedor (hoy solo se captura el número de identificación).

### Visitas y paquetería: cambios (14 oct 2026)
- **Compartir pase:** en cada pase pendiente del residente hay «Compartir pase», WhatsApp y «Copiar enlace». La persona invitada abre `condomia.mx/pase/CÓDIGO` sin cuenta y muestra el QR en la caseta (solo ve condominio, nombre, fecha y horario).
- **Validar QR = Visitas esperadas:** la pantalla lista las visitas de hoy por entrar (como Paquetes esperados), con «Registrar entrada»; escanear el QR o escribir el código quedó como alternativa y también sirve para pases de otra fecha.
- **Foto de la placa** (opcional) al registrar la entrada de visitas con QR, sin QR y de proveedores; el administrador la ve en Admin → Visitas.
- **Paquetería:** se quitó la foto del paquete. Al registrar la llegada de un paquete avisado se pueden **agregar otras unidades** (mismo envío), y hay un formulario para registrar **un paquete que llegó a la caseta para una o más unidades**. Se notifica en la app (y push si está configurado) a los residentes con cuenta de cada unidad; el vigilante ve qué unidades no tienen residente registrado para avisarles en persona.

### Salida de visitas y bitácora solo del administrador (14 oct 2026)
- En **Validar QR** hay una sección **«Dentro del condominio»**: cada visita ingresada hoy tiene el botón **«Se retiró»**. Al pulsarlo desaparece del módulo del vigilante; el registro (entrada, salida y permanencia) se conserva en **Admin → Visitas** (ahora «Bitácora de visitas»).
- El vigilante solo ve las visitas por entrar y las que están dentro hoy (la restricción está en la base de datos, no solo en la pantalla); ya no ve el historial de visitas, ni en su Bitácora. El residente ve «Se retiró» en su visita.
- Una visita que entró y nunca se marcó como retirada deja de aparecer al vigilante al día siguiente y en la bitácora queda como «Sin salida registrada».

### Visitas sin QR: foto de la INE (14 oct 2026)
- Al registrar una **visita sin QR** el vigilante debe tomar la **foto de la INE** del visitante; sin ella no se registra la entrada. La foto solo la ve el **administrador** (Admin → Visitas, columna INE); el vigilante la captura pero no la consulta después. La foto de la placa sigue siendo opcional.
- Las fotos de INE y de placa entran al plazo de **retención de fotos** (Panel maestro → Retención), que hoy está desactivado: definir el plazo.
- [x] **Aviso de privacidad:** actualizado el 14 de octubre (INE de visitantes sin pase, directorio, bitácoras, notificaciones, etc.). Falta la revisión legal (`docs/REVISION_LEGAL.md`).

## Aviso de privacidad del condominio y estados de cuenta del banco (oct 2026)
- Cada condominio tiene su propio aviso firmable (`avisos_condominio`), independiente del aviso de privacidad de la app. Bosque: aviso «Estados de cuenta y movimientos bancarios» (PDF en `public/avisos`). Firma digital en `/residente/aviso` (trazo + datos + IP/agente + hash del texto) en `firmas_aviso`.
- Administración: `/admin/estados-bancarios` (subir PDF mensual, enviar por correo a firmantes en lotes de 25, ver quién firmó). Residentes: `/residente/estados-bancarios`.
- Regla del aviso (Asamblea 21-may-2026): solo firmantes **y al corriente**; configurable con «Exigir estar al corriente» (por defecto sí).
- Pendiente de revisión del condominio: el texto del aviso menciona la plataforma «CondoVive»; si ahora se usa SAC Condomia, publicar una versión nueva del aviso.
- Pendiente: los 95 propietarios deben firmar; enviar el primer estado de cuenta (sept 2026) cuando suban el PDF.

## SOS mejorado (15 oct 2026)
- Vigilante: confirmación con tipo de emergencia y detalle. Avisa a administración y comité (app + push; correo si Resend; WhatsApp si hay plantilla).
- Admin: botón «Marcar atendida» (registra quién y cuándo).
- WhatsApp SOS requiere en Vercel: WHATSAPP_TEMPLATE_SOS (plantilla con 1 variable) y WHATSAPP_SOS_NUMEROS (celulares separados por comas), además de WHATSAPP_TOKEN y WHATSAPP_PHONE_ID.
- Morosidad de septiembre cargada en Bosque: 424 conceptos, $761,910.63; octubre pendiente en las 95 unidades; recargos automáticos siguen pausados.

## Morosidad al 16 de octubre de 2026 (archivo «detallado moroso 161026.xlsx»)

Se aplicó al pie de la letra: 79 unidades, 399 meses abiertos, **$719,899.12** (cuadra con el archivo). Cambios respecto a lo que había: 110 meses que el archivo ya no trae se dieron por pagados **sin abono** (sin recibo ni ingreso nuevo), 44 cuotas con centavos de la casa, 11 recargos de $200, 19 pagos parciales sin abono, 3 meses nuevos (unidad 52 ene-2025; unidades 23 y 61 ene-2026) y el fondo de reserva de julio con pagos parciales. Los 15 abonos ya registrados ($12,204.95) no se tocaron. Respaldo de las cuotas anteriores en la tabla `zz_cuotas_respaldo_191026` (se puede borrar cuando se confirme que todo está bien).
