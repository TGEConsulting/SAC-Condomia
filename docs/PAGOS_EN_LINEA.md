# Pagos en línea: Mercado Pago, Stripe y PayPal

El residente puede pagar su cuota por **transferencia** (siempre disponible, con la CLABE de Finanzas → Cuentas) y, si configuras las llaves, también en línea con **Mercado Pago** , **Stripe** y/o **PayPal**. Cada botón aparece solo si su proveedor está configurado; sin llaves no se muestra ninguno. Todo pago aprobado se aplica solo a la cuota como un abono con folio (`R-AAAA-NNNNN`), sin que el administrador tenga que capturarlo, y no se duplica aunque el proveedor avise varias veces.

Las llaves las cargas **tú** en Vercel (Production) y vuelves a desplegar; yo no las manejo.

## Mercado Pago (Checkout Pro)
Nota: «Mercado Libre» y «Mercado Pago» son de la misma empresa; el cobro se hace con **Mercado Pago**.
1. En [Mercado Pago Developers](https://www.mercadopago.com.mx/developers) crea una aplicación de «Checkout Pro». Empieza con credenciales de prueba.
2. Variables: `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` (recomendada).
3. Webhook en Mercado Pago → Webhooks, evento «Pagos»: `https://condomia.mx/api/mercadopago/webhook`.

## Stripe (Checkout)
1. Cuenta de Stripe México con el negocio verificado.
2. Variables: `STRIPE_SECRET_KEY` (`sk_test_…` para probar, `sk_live_…` en producción) y `STRIPE_WEBHOOK_SECRET` (`whsec_…`).
3. En Stripe → Developers → Webhooks, agrega el endpoint `https://condomia.mx/api/stripe/webhook` con los eventos `checkout.session.completed` y `checkout.session.async_payment_succeeded`.
4. En Stripe → Configuración → Métodos de pago, activa los que quieras ofrecer (tarjeta; OXXO y transferencia SPEI son pagos diferidos: la cuota se marca pagada cuando Stripe confirma).

## PayPal (Checkout)
1. Cuenta **PayPal Business** de México, verificada. En [developer.paypal.com](https://developer.paypal.com) → Apps & Credentials crea una app (primero en «Sandbox» para probar).
2. Variables: `PAYPAL_CLIENT_ID` y `PAYPAL_SECRET`. Para pruebas no pongas nada más; al pasar a producción usa las credenciales «Live» y agrega `PAYPAL_ENV=live`.
3. No requiere webhook: el residente aprueba el pago en PayPal, regresa a la app y ahí se captura el cobro y se aplica a la cuota. Si cierra el navegador antes de volver, no se cobra nada.
4. Cobra en pesos mexicanos (MXN).

## Antes de cobrar de verdad
- [ ] **Quién recibe el dinero.** Con una sola cuenta de Mercado Pago o Stripe, el dinero de las cuotas llega a esa cuenta y de ahí hay que entregarlo al condominio. Eso implica obligaciones fiscales y contractuales (facturación de la comisión, manejo de fondos de terceros). Consúltalo con tu contador y abogado, y reflejalo en los términos y condiciones. La alternativa es que cada condominio use su propia cuenta; hoy el sistema usa una sola.
- [ ] **Comisiones.** Cada proveedor cobra una comisión por pago; decide si la absorbe el condominio, TGE o el residente.
- [ ] Probar con tarjetas y credenciales de prueba antes de pasar a producción (PRUEBAS.md, sección 7b).
- [ ] Actualizar los términos y el aviso de privacidad (terceros que procesan pagos).
