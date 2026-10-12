# Cobro de cuotas en línea (Mercado Pago, Stripe y PayPal)

**Cada condominio cobra con sus propias cuentas.** El dinero de las cuotas llega a la cuenta de Mercado Pago, Stripe o PayPal del condominio, no a SAC Condomia. El administrador de cada condominio pega sus credenciales en **Admin → Configuración → Cobro de cuotas en línea**; se guardan cifradas y no se vuelven a mostrar. La transferencia con CLABE sigue disponible siempre.

El residente ve un botón por cada proveedor **activo** de su condominio. Todo pago aprobado se aplica solo a la cuota como un abono con folio, sin captura manual, y no se duplica aunque el proveedor avise varias veces. Un pago solo puede tocar cuotas del condominio al que pertenece.

## Una sola vez, por parte de TGE (Vercel)
- [ ] Generar la llave de cifrado en tu terminal y cargarla en Vercel como `CREDENCIALES_KEY` (Production); después, volver a desplegar:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

  Guárdala en un lugar seguro: si se pierde, hay que volver a capturar las credenciales de todos los condominios.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` ya cargada (la usa también el cron).

## Para cada condominio (lo hace su administrador)
- **Mercado Pago:** en mercadopago.com.mx/developers crea una aplicación «Checkout Pro» y pega el Access Token. En Webhooks (evento «Pagos») registra la dirección que muestra la pantalla de Configuración (lleva el identificador del condominio) y pega la clave secreta.
- **Stripe:** pega la llave secreta (`sk_test_…` para probar, `sk_live_…` para cobrar). En Developers → Webhooks agrega la dirección que muestra la pantalla, con los eventos `checkout.session.completed` y `checkout.session.async_payment_succeeded`, y pega el secreto `whsec_…`.
- **PayPal:** en developer.paypal.com crea una app (Sandbox para probar, Live para cobrar), pega Client ID y Secret y elige el modo. No requiere webhook.

Se puede empezar en modo de pruebas y luego reemplazar las credenciales por las reales.

## Cobro del servicio a los administradores (aparte)
La cobranza del superadministrador es otra cosa: sirve para cobrar **el servicio SAC Condomia a las administraciones**, con las cuentas propias de Condomia. Aún no está construida. Cuando se haga usará credenciales globales de Condomia (variables de Vercel), separadas de las de cada condominio.

## Antes de cobrar de verdad
- [ ] Cada administración debe tener su cuenta verificada con el proveedor y conocer su comisión por pago.
- [ ] Probar con tarjetas y credenciales de prueba antes de pasar a producción (PRUEBAS.md, 7b).
- [ ] Actualizar términos y aviso de privacidad (terceros que procesan pagos).

## Estado actual: APAGADO
Por decisión, **por ahora solo se reciben pagos por transferencia y el administrador los registra a mano**. El cobro en línea está apagado con un interruptor: sin la variable `PAGOS_EN_LINEA=si` en Vercel no se muestran botones de pago a los residentes, no se puede iniciar un cobro y la sección «Cobro de cuotas en línea» no aparece en Configuración. Todo el código y las credenciales ya guardadas se conservaron (las credenciales quedaron pausadas). Para volver a encenderlo: definir `PAGOS_EN_LINEA=si` en Vercel, volver a desplegar y reactivar los proveedores en Configuración.
