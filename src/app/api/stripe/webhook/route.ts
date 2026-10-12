import { conciliarSesionStripe, firmaStripeValida, stripeConfigurado } from "@/lib/stripe";

/** Aviso de Stripe. La firma se valida sobre el cuerpo exacto; solo se atienden pagos de Checkout. */
export async function POST(request: Request) {
  if (!stripeConfigurado()) return new Response("Stripe no configurado", { status: 503 });
  const cuerpo = await request.text();
  if (!firmaStripeValida(cuerpo, request.headers.get("stripe-signature"))) return new Response("Firma inválida", { status: 401 });

  let evento: { type?: string; data?: { object?: unknown } };
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  // «async_payment_succeeded»: métodos diferidos, como OXXO o transferencia
  if (evento.type === "checkout.session.completed" || evento.type === "checkout.session.async_payment_succeeded") {
    await conciliarSesionStripe(evento.data?.object as Parameters<typeof conciliarSesionStripe>[0]);
  }
  return new Response("OK", { status: 200 });
}
