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

## Stripe: tarjeta, OXXO y SPEI, solo propietarios, con comisión a cargo del residente
- **Métodos:** el Checkout de Stripe ofrece tarjeta, OXXO (referencia para pagar en tienda, vigente 3 días) y SPEI (transferencia con CLABE de Stripe). OXXO y SPEI deben estar **habilitados en la cuenta de Stripe México** del condominio; el SPEI además requiere probarse en modo de pruebas antes de cobrar.
- **Solo propietarios:** los botones de pago en línea (todos los proveedores) solo se muestran a propietarios, y el servidor lo valida también al iniciar el pago.
- **Comisión:** el residente paga la cuota más la comisión de Stripe, de modo que al condominio le llegue la cuota completa. Tarifa por defecto de tarjeta en México: 3.6 % + $3.00 MXN + IVA de 16 % sobre la comisión (ej.: cuota de $950 → comisión de $45.03, paga $995.03). Se aplica la misma comisión a todos los métodos; puede cambiarse por condominio agregando `comision_pct` y `comision_fija` a las credenciales de Stripe. Al residente se le muestra el desglose antes de pagar.
- **Conciliación:** el pago aprobado abona a la cuota solo el monto de la cuota (sin la comisión) y el monto cobrado debe coincidir con cuota + comisión; si no, queda «por revisar».
- **Pendiente de encender:** `PAGOS_EN_LINEA=si` y `CREDENCIALES_KEY` en Vercel, y las credenciales de Stripe en Configuración (ver arriba).

## SPEI con CLABE fija por unidad (Stripe México) — en prueba, apagado
Cada unidad recibe una **CLABE propia** dentro de la cuenta de Stripe del condominio. El propietario la guarda como contacto en su banco y transfiere cuando quiera; el pago se aplica solo a sus cuotas pendientes, de la más antigua a la más nueva, con folio, sin comprobante ni captura. Si transfiere de más, el excedente queda como saldo a favor (menos de $1 se suma al último pago como centavos). No es domiciliación: el vecino siempre manda la transferencia.

- **Dónde:** propietario → Cuenta → «Pagar por SPEI con la CLABE de mi unidad» (`/residente/spei`). Administración → Cobranza → «SPEI por unidad» (`/admin/cobranza/spei`): transferencias recibidas, comisión, folios, reintento de las que queden «por revisar», alta de CLABE por unidad y, en prueba, «Simular transferencia».
- **Cómo funciona:** al pedir la CLABE se crea un cliente de Stripe para la unidad (reconciliación manual) y se piden sus instrucciones SPEI (`funding_instructions`, `mx_bank_transfer`). Cuando llega dinero, Stripe manda `customer_cash_balance_transaction.created`; la app cobra exactamente ese monto del saldo del cliente con un PaymentIntent (`customer_balance`) y la función `aplicar_spei` lo reparte en las cuotas. No se cobra ni se aplica dos veces aunque Stripe repita el aviso.
- **Base de datos:** migración `supabase/migrations/spei_clabe_por_unidad.sql` (tablas `spei_clabes` y `spei_transferencias`, función `aplicar_spei`). Solo el servidor escribe; los propietarios ven lo de su unidad y la administración lo de su condominio.
- **Interruptores en Vercel:** `PAGOS_EN_LINEA=si` y `SPEI_POR_UNIDAD=si`. Con llaves reales (`sk_live_…`) no hace nada salvo que además exista `SPEI_PERMITIR_PRODUCCION=si`.
- **En Stripe (cuenta del condominio):** activar «Transferencias bancarias» en Métodos de pago y agregar el evento `customer_cash_balance_transaction.created` al webhook que ya usa el condominio (`/api/stripe/webhook?c=…`). El beneficiario que ve el vecino es el nombre del negocio de esa cuenta: debe ser el de la asociación.
- **Costos y tiempos (Stripe México, dic. 2026):** $7.00 MXN + IVA por transferencia recibida y por reembolso; mínimo $10 MXN; confirmación normalmente en 30 minutos en día hábil (hasta 1 día hábil); el dinero llega a la cuenta bancaria del condominio en hasta 3 días hábiles. La comisión la absorbe el condominio (al vecino se le abona lo que transfirió).
- **En modo de prueba** las CLABE que da Stripe no son válidas para transferir; se prueba con «Simular transferencia».
