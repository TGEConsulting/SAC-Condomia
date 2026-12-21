# Suscripción mensual de cada condominio (Stripe)

Esto es el **cobro del servicio SAC Condomia a las administraciones**, con la cuenta de Stripe de TGE. No tiene que ver con el cobro de cuotas a los residentes (ver PAGOS_EN_LINEA.md), que usa la cuenta de cada condominio.

## Cómo funciona
- **Precio = el que escribe el superadministrador.** En Panel maestro → Planes, cada plan se liga a un paquete de módulos (Básico, Esencial, Pro, Premium). Su «Precio mensual» y su «Precio anual» son lo que se cobra, **más 16 % de IVA** (la landing dice «+ IVA»). Empresarial (sin precio) no se cobra en línea.
- **Mensual o anual:** la administración elige al pagar. La migración llena el precio anual con 10 mensualidades (Básico $4,500, Esencial $9,000, Pro $12,000, Premium $15,000, más IVA); se puede editar, y si se deja vacío ese plan solo se ofrece por mes.
- **Si cambias un precio**, al guardar el plan se ajustan en Stripe todas las suscripciones vivas de ese paquete: el nuevo monto se cobra **desde su siguiente periodo**, sin prorrateo. Lo mismo al cambiar el plan de un condominio en su ficha.
- **Alta:** el administrador del condominio entra a su menú **Suscripción** y paga con tarjeta en Stripe Checkout. El cargo se repite cada mes.
- **Acceso según el pago** (webhook `/api/stripe/suscripciones`):
  - Activa o en periodo de prueba: acceso normal.
  - Pago atrasado (`past_due`): sigue con acceso mientras Stripe reintenta el cobro.
  - Sin pagar (`unpaid`), cancelada, pausada o pago inicial vencido: el condominio queda **suspendido**.
  - Cuando el pago se confirma, se **reactiva solo**, pero solo si lo suspendió la falta de pago. Una suspensión hecha a mano desde el Panel maestro no se levanta sola.
  - Los condominios que nunca se han suscrito no se tocan.
  - **Prueba gratis:** si el condominio entró por la prueba gratis (tabla `altas_prueba`), al confirmarse el pago su prueba queda «convertida» y ya no se suspende al vencer. Si la prueba ya había vencido y por eso estaba suspendido, se reactiva solo. Si la tabla aún no existe en la base, esto no hace nada.
- **Una sola suscripción por condominio:**
  - Al abrir el pago se cierran los pagos de suscripción que el condominio dejó abiertos y se pregunta a Stripe si ya tiene una suscripción viva (no solo a la base, porque el aviso del pago anterior puede venir en camino). Si la tiene, no se abre otro pago.
  - Si aun así se cobran dos (dos pagos casi al mismo tiempo), la segunda se **reembolsa completa y se cancela** sola, y queda en el registro del servidor («Suscripción duplicada»). La que quedó registrada primero sigue igual.
- **Condominio suspendido:** sus usuarios ya no entran; el administrador ve el condominio en «Condominios suspendidos» al elegir condominio y puede **pagar y reactivar** desde ahí.
- **Cancelación:** el administrador puede cancelar al final del periodo pagado (conserva el acceso hasta esa fecha) y arrepentirse antes. Desde la ficha del condominio en el Panel maestro también se puede cancelar al final del periodo, reanudar o **cancelar ya y suspender**.
- **Cambiar tarjeta y ver recibos:** botón que abre el portal de clientes de Stripe.

## Lo que falta configurar (TGE)
1. **Migración**: aplicar `supabase/migrations/suscripciones_stripe.sql` (agrega `planes.clave`, `planes.precio_anual`, la tabla `suscripciones` y hace que el vencimiento de la prueba gratis no suspenda a quien ya paga). Primero en una copia de prueba de la base.
2. **Variables en Vercel** (nunca en el código):
   - `STRIPE_SUSCRIPCIONES_SECRET_KEY` = llave secreta de **prueba** de la cuenta de TGE (`sk_test_…`, o mejor una llave restringida `rk_test_…` con permiso de escritura en Customers, Products, Checkout Sessions, Subscriptions, Customer portal y Refunds, y de lectura en Invoices y Payment Intents). El nombre es distinto a propósito de la `STRIPE_SECRET_KEY` que ya existía en Vercel, para no mezclar cuentas: el cobro de cuotas usa las llaves de cada condominio (Configuración) y no lee ninguna de las dos. Con una `sk_live_…` la app no cobra a menos que también exista `SUSCRIPCIONES_MODO=produccion`.
   - `STRIPE_SUSCRIPCIONES_WEBHOOK_SECRET` = secreto `whsec_…` del webhook del paso 3.
3. **Webhook en Stripe** (Developers → Webhooks, modo de prueba): dirección `https://TU-DOMINIO/api/stripe/suscripciones` con los eventos `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid` e `invoice.payment_failed`. Si pruebas en una vista previa de Vercel con protección de acceso, Stripe no podrá entregar los avisos; usa una dirección sin protección o el Stripe CLI (`stripe listen --forward-to localhost:3000/api/stripe/suscripciones`).
4. **Portal de clientes** (Settings → Billing → Customer portal, modo de prueba): guardar la configuración una vez; sin eso el botón «Cambiar tarjeta y ver recibos» da error.
5. **Reintentos** (Settings → Billing → Revenue recovery): elegir qué pasa cuando fallan todos los reintentos. «Cancelar la suscripción» o «Marcarla como sin pagar» suspenden el condominio.
6. Revisar en Panel maestro → Planes que cada plan tenga su paquete ligado (la migración liga solos Básico, Esencial, Pro, Premium y Empresarial por su nombre).

Los productos de Stripe (`sac_condomia_plan_basico`, etc.) se crean solos la primera vez que alguien paga ese plan.

## Cómo probar (modo de prueba, sin dinero real)
1. Como administrador de un condominio de prueba con plan Básico, abre **Suscripción** y pulsa **Pagar por mes** (o **Pagar por año** para probar el anual).
2. Paga con la tarjeta **4242 4242 4242 4242**, cualquier fecha futura, cualquier CVC y cualquier código postal. Al volver, el estado pasa a «Activa» en cuanto llega el aviso de Stripe (recarga la página).
3. Otras tarjetas útiles en el pago:
   - **4000 0025 0000 3155**: pide autenticación 3D Secure.
   - **4000 0000 0000 9995**: rechazada por fondos insuficientes (la suscripción no se crea).
4. **Cambio de precio:** en Planes cambia el precio de Básico y guarda; en Stripe la suscripción muestra el nuevo monto para la siguiente factura.
5. **Cancelación:** «Cancelar suscripción» deja la fecha de término; «Seguir con la suscripción» la quita. En el Panel maestro, «Cancelar ya y suspender» suspende el condominio y el administrador lo ve en «Condominios suspendidos», donde puede volver a pagar con 4242 y el condominio se reactiva.
6. **Suspensión desde Stripe:** cancelar la suscripción en el panel de Stripe también suspende el condominio. Para probar un cobro mensual que falla hace falta un *test clock* de Stripe; es opcional.
