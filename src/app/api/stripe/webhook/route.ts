import { cargarConfig } from "@/lib/pagos-config";
import { conciliarSesionStripe, firmaStripeValida } from "@/lib/stripe";
import { procesarTransferencia, type MovimientoSaldo } from "@/lib/spei";

/** Aviso de Stripe de un condominio (?c=). La firma se valida sobre el cuerpo exacto con el secreto de su webhook. */
export async function POST(request: Request) {
  const condominioId = new URL(request.url).searchParams.get("c") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(condominioId)) return new Response("Falta el condominio", { status: 400 });
  const acceso = await cargarConfig(condominioId, "stripe");
  if (!acceso) return new Response("Stripe no configurado", { status: 503 });

  const cuerpo = await request.text();
  if (!firmaStripeValida(cuerpo, request.headers.get("stripe-signature"), acceso.cfg.webhook_secret)) return new Response("Firma inválida", { status: 401 });

  let evento: { type?: string; data?: { object?: unknown } };
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  // «async_payment_succeeded»: métodos diferidos, como OXXO o transferencia
  if (evento.type === "checkout.session.completed" || evento.type === "checkout.session.async_payment_succeeded") {
    await conciliarSesionStripe(evento.data?.object as Parameters<typeof conciliarSesionStripe>[0], condominioId);
  }
  // Transferencia SPEI a la CLABE fija de una unidad: se cobra del saldo del cliente y se aplica a sus cuotas
  if (evento.type === "customer_cash_balance_transaction.created") {
    const r = await procesarTransferencia(evento.data?.object as MovimientoSaldo, condominioId);
    if (!r.ok) return new Response("No se pudo procesar", { status: 500 }); // Stripe reintenta
  }
  return new Response("OK", { status: 200 });
}
