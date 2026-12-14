import { firmaStripeValida } from "@/lib/stripe";
import { suscripcionesConfiguradas } from "@/lib/suscripciones";
import { sincronizarDesdeStripe } from "@/lib/mercado-suscripcion";

/**
 * Aviso de Stripe sobre las suscripciones de SAC Condomia (cuenta de TGE): la de cada condominio y la de los
 * vecinos vendedores del Mercado vecinal (metadata[tipo]=mercado). La firma se valida sobre el cuerpo
 * exacto con STRIPE_WEBHOOK_SECRET. No se confía en el contenido del aviso: se toma solo el identificador de la
 * suscripción y se consulta su estado actual en Stripe, así un aviso repetido o fuera de orden no hace daño.
 */
export async function POST(request: Request) {
  const secreto = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!suscripcionesConfiguradas() || !secreto) return new Response("Suscripciones no configuradas", { status: 503 });

  const cuerpo = await request.text();
  if (!firmaStripeValida(cuerpo, request.headers.get("stripe-signature"), secreto)) return new Response("Firma inválida", { status: 401 });

  let evento: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  const subId = suscripcionDelEvento(evento.type ?? "", evento.data?.object ?? {});
  if (!subId) return new Response("OK", { status: 200 });

  try {
    await sincronizarDesdeStripe(subId);
  } catch (e) {
    // 500 para que Stripe vuelva a intentar más tarde
    console.error("Webhook de suscripciones: no se pudo sincronizar", subId, e);
    return new Response("No se pudo procesar", { status: 500 });
  }
  return new Response("OK", { status: 200 });
}

/** Identificador de la suscripción a la que se refiere el aviso, o null si el aviso no es de suscripciones. */
function suscripcionDelEvento(tipo: string, o: Record<string, unknown>): string | null {
  const texto = (v: unknown) => (typeof v === "string" && v.startsWith("sub_") ? v : null);
  if (tipo === "checkout.session.completed") return o.mode === "subscription" ? texto(o.subscription) : null;
  if (tipo.startsWith("customer.subscription.")) return texto(o.id);
  if (tipo === "invoice.paid" || tipo === "invoice.payment_failed") {
    // Según la versión de la API, la suscripción viene en invoice.subscription o en invoice.parent.subscription_details
    const padre = o.parent as { subscription_details?: { subscription?: unknown } } | undefined;
    return texto(o.subscription) ?? texto(padre?.subscription_details?.subscription);
  }
  return null;
}
