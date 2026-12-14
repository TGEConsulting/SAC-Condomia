import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { centavosConIva, ErrorStripe, stripe, suscripcionesConfiguradas, sincronizarSuscripcion } from "@/lib/suscripciones";

/**
 * Suscripción para publicar en el Mercado vecinal: la paga cada vecino vendedor a TGE (misma cuenta de Stripe que
 * las suscripciones de los condominios, mismas llaves y mismo webhook /api/stripe/suscripciones).
 *
 * - Precio único sin IVA en `mercado_config.precio_mensual` (Panel maestro → Planes). Vacío = «Precio por definir»:
 *   nadie puede pagar todavía. Al cobrar se suma el 16 % de IVA, como en los planes.
 * - Si el superadministrador cambia el precio, las suscripciones vivas se ajustan desde su siguiente periodo (sin prorrateo).
 * - Con la suscripción activa (o en past_due mientras Stripe reintenta) el vendedor aprobado publica;
 *   si se cancela o queda sin pagar, sus productos dejan de verse (lo decide la base con private.mercado_puede_publicar).
 * - Solo modo de prueba mientras no exista SUSCRIPCIONES_MODO=produccion (ver lib/suscripciones.ts).
 * - Las suscripciones se distinguen por metadata[tipo]=mercado y metadata[vendedor_id].
 */

const PRODUCTO = "sac_condomia_mercado_publicar";
const VIVA = ["active", "trialing", "past_due", "unpaid", "paused"];

export const ETIQUETA_SUSCRIPCION_VENDEDOR: Record<string, string> = {
  sin_suscripcion: "Sin suscripción",
  incomplete: "Pago inicial pendiente",
  incomplete_expired: "Pago inicial vencido",
  trialing: "En periodo de prueba",
  active: "Activa",
  past_due: "Pago atrasado (Stripe reintenta el cobro)",
  unpaid: "Sin pagar",
  canceled: "Cancelada",
  paused: "Pausada",
};

type Resultado = { ok: true; url?: string } | { ok: false; error: string };

/** Precio mensual sin IVA de la suscripción para publicar, o null si está «por definir». */
export async function precioMercado(): Promise<number | null> {
  const { data } = await adminClient().from("mercado_config").select("precio_mensual").maybeSingle();
  const p = data?.precio_mensual;
  return p === null || p === undefined || !(Number(p) > 0) ? null : Number(p);
}

type Vendedor = {
  id: string;
  condominio_id: string;
  user_id: string;
  negocio: string;
  estado: string;
  exento_suscripcion: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  suscripcion_estado: string;
};

async function leerVendedor(id: string): Promise<Vendedor | null> {
  const { data } = await adminClient()
    .from("mercado_vendedores")
    .select("id, condominio_id, user_id, negocio, estado, exento_suscripcion, stripe_customer_id, stripe_subscription_id, suscripcion_estado")
    .eq("id", id)
    .maybeSingle();
  return (data as Vendedor | null) ?? null;
}

const viva = (v: Vendedor | null) => !!v?.stripe_subscription_id && VIVA.includes(v.suscripcion_estado);

async function producto(): Promise<string> {
  try {
    await stripe("GET", `/products/${PRODUCTO}`);
  } catch (e) {
    if (!(e instanceof ErrorStripe) || e.estatus !== 404) throw e;
    await stripe("POST", "/products", { id: PRODUCTO, name: "SAC Condomia · Mercado vecinal (suscripción para publicar)", "metadata[tipo]": "mercado" }, `producto-${PRODUCTO}`);
  }
  return PRODUCTO;
}

function precioEnLinea(prefijo: string, precio: number): Record<string, string> {
  return {
    [`${prefijo}[currency]`]: "mxn",
    [`${prefijo}[product]`]: PRODUCTO,
    [`${prefijo}[unit_amount]`]: String(centavosConIva(precio)),
    [`${prefijo}[recurring][interval]`]: "month",
  };
}

/**
 * Abre Stripe Checkout para que el vecino vendedor pague su suscripción. `userId` debe ser el dueño del vendedor
 * (la acción del servidor ya lo comprobó con la sesión).
 */
export async function iniciarSuscripcionVendedor(vendedorId: string, userId: string, correo: string | null, origen: string): Promise<Resultado> {
  if (!suscripcionesConfiguradas()) return { ok: false, error: "El cobro de la suscripción aún no está configurado." };
  const v = await leerVendedor(vendedorId);
  if (!v || v.user_id !== userId) return { ok: false, error: "No se encontró tu tienda." };
  if (v.estado !== "aprobado") return { ok: false, error: "La administración debe aprobar tu tienda antes de pagar la suscripción." };
  if (v.exento_suscripcion) return { ok: false, error: "Tu tienda tiene cortesía: puedes publicar sin pagar." };
  if (viva(v)) return { ok: false, error: "Ya tienes una suscripción." };
  const precio = await precioMercado();
  if (precio === null) return { ok: false, error: "El precio de la suscripción aún está por definir. Te avisaremos cuando puedas pagarla." };

  const db = adminClient();
  try {
    let cliente = v.stripe_customer_id;
    if (!cliente) {
      const c = await stripe<{ id: string }>(
        "POST",
        "/customers",
        { name: v.negocio, ...(correo ? { email: correo } : {}), "metadata[tipo]": "mercado", "metadata[vendedor_id]": v.id, "metadata[condominio_id]": v.condominio_id },
        `cliente-mercado-${v.id}`,
      );
      cliente = c.id;
      await db.from("mercado_vendedores").update({ stripe_customer_id: cliente }).eq("id", v.id);
    }
    await producto();
    const sesion = await stripe<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer: cliente,
      client_reference_id: v.id,
      "metadata[tipo]": "mercado",
      "metadata[vendedor_id]": v.id,
      "subscription_data[metadata][tipo]": "mercado",
      "subscription_data[metadata][vendedor_id]": v.id,
      "line_items[0][quantity]": "1",
      ...precioEnLinea("line_items[0][price_data]", precio),
      "payment_method_types[0]": "card",
      locale: "es",
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
      success_url: `${origen}/residente/mercado/vender?ok=${encodeURIComponent("Recibimos tu pago. Podrás publicar en cuanto Stripe lo confirme.")}`,
      cancel_url: `${origen}/residente/mercado/vender?error=${encodeURIComponent("No se completó el pago.")}`,
    });
    return { ok: true, url: sesion.url };
  } catch (e) {
    console.error("Mercado: no se pudo iniciar el pago de la suscripción", e);
    return { ok: false, error: "No se pudo abrir el pago con Stripe. Intenta de nuevo." };
  }
}

type SubStripe = {
  id: string;
  status: string;
  customer: string;
  cancel_at_period_end: boolean;
  cancel_at: number | null;
  current_period_end?: number;
  metadata?: { tipo?: string; vendedor_id?: string };
  items: { data: { id: string; current_period_end?: number; price: { unit_amount: number | null; product: string } }[] };
};

/** Guarda en el vendedor lo que Stripe dice de su suscripción. No importa el orden ni si el aviso llega repetido. */
async function sincronizarVendedor(sub: SubStripe): Promise<{ ok: boolean; estado?: string }> {
  const vendedorId = sub.metadata?.vendedor_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(vendedorId)) return { ok: false };
  const v = await leerVendedor(vendedorId);
  if (!v || v.stripe_customer_id !== sub.customer) return { ok: false };
  // Un aviso de una suscripción anterior, ya reemplazada, no toca a la vigente.
  if (v.stripe_subscription_id && v.stripe_subscription_id !== sub.id && !["active", "trialing", "past_due"].includes(sub.status)) return { ok: true, estado: v.suscripcion_estado };
  const item = sub.items.data[0];
  const fin = item?.current_period_end ?? sub.current_period_end ?? null;
  await adminClient()
    .from("mercado_vendedores")
    .update({
      stripe_subscription_id: sub.id,
      suscripcion_estado: sub.status,
      suscripcion_monto: item?.price.unit_amount != null ? item.price.unit_amount / 100 : null,
      periodo_fin: fin ? new Date(fin * 1000).toISOString() : null,
      cancelar_al_final: sub.cancel_at_period_end || !!sub.cancel_at,
    })
    .eq("id", v.id);
  return { ok: true, estado: sub.status };
}

/**
 * Punto de entrada del webhook: decide si la suscripción es de un vendedor del mercado o de un condominio.
 * Siempre consulta el estado actual en Stripe (no confía en el contenido del aviso).
 */
export async function sincronizarDesdeStripe(subId: string): Promise<{ ok: boolean; estado?: string }> {
  const sub = await stripe<SubStripe>("GET", `/subscriptions/${encodeURIComponent(subId)}`);
  if (sub.metadata?.tipo === "mercado") return sincronizarVendedor(sub);
  return sincronizarSuscripcion(subId);
}

/** Cancela al final del periodo pagado (sigue publicando hasta esa fecha) o reanuda. */
export async function cancelarVendedorAlFinal(vendedorId: string, cancelar: boolean): Promise<Resultado> {
  const v = await leerVendedor(vendedorId);
  if (!suscripcionesConfiguradas() || !v?.stripe_subscription_id || !viva(v)) return { ok: false, error: "No hay una suscripción activa." };
  try {
    await stripe("POST", `/subscriptions/${v.stripe_subscription_id}`, { cancel_at_period_end: cancelar ? "true" : "false" });
    await sincronizarDesdeStripe(v.stripe_subscription_id);
    return { ok: true };
  } catch (e) {
    console.error("Mercado: no se pudo cambiar la cancelación", e);
    return { ok: false, error: "Stripe no aceptó el cambio. Intenta de nuevo." };
  }
}

/** Portal de Stripe para que el vendedor cambie su tarjeta o descargue sus recibos. */
export async function portalVendedor(vendedorId: string, origen: string): Promise<Resultado> {
  const v = await leerVendedor(vendedorId);
  if (!suscripcionesConfiguradas() || !v?.stripe_customer_id) return { ok: false, error: "Aún no hay datos de pago para tu tienda." };
  try {
    const p = await stripe<{ url: string }>("POST", "/billing_portal/sessions", { customer: v.stripe_customer_id, return_url: `${origen}/residente/mercado/vender`, locale: "es" });
    return { ok: true, url: p.url };
  } catch (e) {
    console.error("Mercado: no se pudo abrir el portal", e);
    return { ok: false, error: "No se pudo abrir el portal de Stripe. Intenta más tarde." };
  }
}

/** Tras cambiar el precio en Panel maestro: ajusta las suscripciones vivas desde su siguiente periodo, sin prorrateo. */
export async function ajustarPreciosMercado(): Promise<{ ajustadas: number; errores: number }> {
  if (!suscripcionesConfiguradas()) return { ajustadas: 0, errores: 0 };
  const precio = await precioMercado();
  if (precio === null) return { ajustadas: 0, errores: 0 };
  const { data } = await adminClient().from("mercado_vendedores").select("id, stripe_subscription_id, suscripcion_estado").not("stripe_subscription_id", "is", null);
  let ajustadas = 0;
  let errores = 0;
  for (const v of data ?? []) {
    if (!VIVA.includes(v.suscripcion_estado)) continue;
    try {
      const sub = await stripe<SubStripe>("GET", `/subscriptions/${v.stripe_subscription_id}`);
      const item = sub.items.data[0];
      if (!item || item.price.unit_amount === centavosConIva(precio)) continue;
      await producto();
      await stripe("POST", `/subscription_items/${item.id}`, { ...precioEnLinea("price_data", precio), proration_behavior: "none" });
      await sincronizarVendedor(await stripe<SubStripe>("GET", `/subscriptions/${sub.id}`));
      ajustadas++;
    } catch (e) {
      console.error("Mercado: no se pudo ajustar el precio", v.id, e);
      errores++;
    }
  }
  return { ajustadas, errores };
}
