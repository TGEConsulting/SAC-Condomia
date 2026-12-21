import "server-only";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Cobro del servicio SAC Condomia a cada condominio: una suscripción mensual con la cuenta de Stripe de TGE
 * (no con la del condominio; esa es para las cuotas de los residentes, ver lib/stripe.ts).
 *
 * - El precio sale de la tabla `planes` (Panel maestro → Planes), ligado por `planes.clave` al plan del condominio:
 *   `precio_mensual` para el pago mensual y `precio_anual` para el anual (vacío = no se ofrece por año).
 *   Si el superadministrador cambia un precio, las suscripciones vivas de ese plan y periodicidad se ajustan y el
 *   nuevo monto se cobra a partir del siguiente periodo (sin prorrateo).
 * - El acceso se activa o suspende según lo que Stripe confirma (webhook /api/stripe/suscripciones).
 * - Variables de entorno (solo en Vercel, nunca en el código):
 *     STRIPE_SUSCRIPCIONES_SECRET_KEY            llave secreta de la cuenta de TGE (sk_test_… para probar)
 *     STRIPE_SUSCRIPCIONES_WEBHOOK_SECRET        secreto whsec_… del webhook de suscripciones
 *     SUSCRIPCIONES_MODO=produccion  solo cuando TGE decida cobrar de verdad; sin ella se rechazan las llaves sk_live_
 */

const API = "https://api.stripe.com/v1";
/** Los precios de los planes se publican «+ IVA»: al cobrar se suma el 16 %. */
export const IVA_SUSCRIPCION = 0.16;

/** Estados de Stripe con los que el condominio conserva el acceso. past_due = cobro fallido, Stripe sigue reintentando. */
const CON_ACCESO = ["active", "trialing", "past_due"];
/** Estados con los que el condominio se suspende por falta de pago o por cancelación. */
const SIN_ACCESO = ["canceled", "unpaid", "incomplete_expired", "paused"];
/** Estados de una suscripción que sigue viva (no se puede iniciar otra mientras exista). */
const VIVA = ["active", "trialing", "past_due", "unpaid", "paused"];

export const ETIQUETA_ESTADO: Record<string, string> = {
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

/** Llave de Stripe de TGE. Por ahora solo se aceptan llaves de prueba, salvo que SUSCRIPCIONES_MODO=produccion. */
function llave(): string | null {
  const k = process.env.STRIPE_SUSCRIPCIONES_SECRET_KEY?.trim() ?? "";
  if (/^(sk|rk)_test_/.test(k)) return k;
  if (/^(sk|rk)_live_/.test(k) && process.env.SUSCRIPCIONES_MODO === "produccion") return k;
  return null;
}

export const suscripcionesConfiguradas = () => !!llave() && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
export const modoSuscripciones = (): "prueba" | "produccion" => (llave()?.includes("_live_") ? "produccion" : "prueba");

/** Centavos que se cobran por un precio de plan escrito sin IVA. */
export const centavosConIva = (precio: number) => Math.round(precio * (1 + IVA_SUSCRIPCION) * 100);

class ErrorStripe extends Error {
  constructor(
    public estatus: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Llamada a la API de Stripe con forma `application/x-www-form-urlencoded`, como el resto de la app. */
async function stripe<T = Record<string, unknown>>(metodo: "GET" | "POST" | "DELETE", ruta: string, datos?: Record<string, string>, idempotencia?: string): Promise<T> {
  const k = llave();
  if (!k) throw new ErrorStripe(0, "Stripe no está configurado");
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${k}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencia ? { "Idempotency-Key": idempotencia } : {}),
    },
    body: datos ? new URLSearchParams(datos) : undefined,
    cache: "no-store",
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorStripe(r.status, json?.error?.message ?? `Stripe respondió ${r.status}`);
  return json as T;
}

export type Periodicidad = "mensual" | "anual";
type Plan = { clave: string; nombre: string; precio: number | null; precioAnual: number | null };

/** Plan editable ligado a un paquete (basico, esencial…), con sus precios sin IVA (null = a la medida o sin pago anual). */
export async function planDe(clave: string): Promise<Plan | null> {
  const { data } = await adminClient().from("planes").select("clave, nombre, precio_mensual, precio_anual").eq("clave", clave).maybeSingle();
  if (!data) return null;
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return { clave: data.clave, nombre: data.nombre, precio: num(data.precio_mensual), precioAnual: num(data.precio_anual) };
}

/** Precio sin IVA del plan en esa periodicidad, o null si no se puede cobrar en línea así. */
export function precioDe(plan: Plan | null, periodicidad: Periodicidad): number | null {
  const p = periodicidad === "anual" ? plan?.precioAnual : plan?.precio;
  return p !== null && p !== undefined && p > 0 ? p : null;
}

/** Un producto de Stripe por plan, con identificador fijo; se crea la primera vez que se usa. */
async function productoDe(plan: Plan): Promise<string> {
  const id = `sac_condomia_plan_${plan.clave}`;
  try {
    await stripe("GET", `/products/${id}`);
  } catch (e) {
    if (!(e instanceof ErrorStripe) || e.estatus !== 404) throw e;
    await stripe("POST", "/products", { id, name: `SAC Condomia · Plan ${plan.nombre}`, "metadata[plan]": plan.clave }, `producto-${id}`);
  }
  return id;
}

/** Datos del precio en línea (price_data) que siguen al precio editable del plan. */
function precioEnLinea(prefijo: string, producto: string, precio: number, periodicidad: Periodicidad): Record<string, string> {
  return {
    [`${prefijo}[currency]`]: "mxn",
    [`${prefijo}[product]`]: producto,
    [`${prefijo}[unit_amount]`]: String(centavosConIva(precio)),
    [`${prefijo}[recurring][interval]`]: periodicidad === "anual" ? "year" : "month",
  };
}

export type Suscripcion = {
  condominio_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  estado: string;
  plan: string | null;
  periodicidad: Periodicidad;
  monto: number | null;
  periodo_fin: string | null;
  cancelar_al_final: boolean;
  suspendido_por_pago: boolean;
};

export async function leerSuscripcion(condominioId: string): Promise<Suscripcion | null> {
  const { data } = await adminClient().from("suscripciones").select("*").eq("condominio_id", condominioId).maybeSingle();
  return (data as Suscripcion | null) ?? null;
}

export const suscripcionViva = (s: Suscripcion | null) => !!s?.stripe_subscription_id && VIVA.includes(s.estado);

type Resultado = { ok: true; url?: string; mensaje?: string } | { ok: false; error: string };

/** Alta: abre Stripe Checkout para que la administración pague el plan de su condominio con tarjeta. */
export async function iniciarSuscripcion(condominioId: string, correo: string | null, origen: string, periodicidad: Periodicidad): Promise<Resultado> {
  if (!suscripcionesConfiguradas()) return { ok: false, error: "El cobro de la suscripción aún no está configurado." };
  const db = adminClient();
  const { data: condo } = await db.from("condominios").select("nombre, plan").eq("id", condominioId).single();
  if (!condo) return { ok: false, error: "No se encontró el condominio." };
  const plan = await planDe(condo.plan);
  if (!plan) return { ok: false, error: "El plan de este condominio no tiene precio configurado. Escribe a soporte." };
  if (plan.precio === null || plan.precio <= 0) return { ok: false, error: `El plan ${plan.nombre} es a la medida: se cobra por cotización, no en línea.` };
  const precio = precioDe(plan, periodicidad);
  if (precio === null) return { ok: false, error: `El plan ${plan.nombre} no tiene pago anual.` };

  const actual = await leerSuscripcion(condominioId);
  if (suscripcionViva(actual)) return { ok: false, error: "Este condominio ya tiene una suscripción." };

  try {
    let cliente = actual?.stripe_customer_id ?? null;
    if (!cliente) {
      const c = await stripe<{ id: string }>(
        "POST",
        "/customers",
        { name: condo.nombre, ...(correo ? { email: correo } : {}), "metadata[condominio_id]": condominioId },
        `cliente-${condominioId}`,
      );
      cliente = c.id;
      await db.from("suscripciones").upsert({ condominio_id: condominioId, stripe_customer_id: cliente, actualizado_en: new Date().toISOString() }, { onConflict: "condominio_id" });
    }
    // Evita dos suscripciones: primero se cierran los pagos que quedaron abiertos (otra pestaña u otro administrador)
    // y luego se pregunta a Stripe, no solo a la base, porque el aviso del pago anterior puede venir en camino.
    await caducarPagosAbiertos(cliente);
    const vivas = await suscripcionesVivasEnStripe(cliente);
    if (vivas.length) {
      await sincronizarSuscripcion(vivas[0].id).catch((e) => console.error("Suscripción: no se pudo sincronizar la existente", e));
      return { ok: false, error: "Este condominio ya tiene una suscripción. Recarga la página para verla." };
    }
    const producto = await productoDe(plan);
    const sesion = await stripe<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer: cliente,
      client_reference_id: condominioId,
      "metadata[condominio_id]": condominioId,
      "subscription_data[metadata][condominio_id]": condominioId,
      "subscription_data[metadata][plan]": plan.clave,
      "subscription_data[metadata][periodicidad]": periodicidad,
      "line_items[0][quantity]": "1",
      ...precioEnLinea("line_items[0][price_data]", producto, precio, periodicidad),
      "payment_method_types[0]": "card",
      locale: "es",
      // Media hora para pagar: evita que queden abiertas dos sesiones que terminen en dos suscripciones.
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
      success_url: `${origen}/suscripcion?ok=${encodeURIComponent("Recibimos tu pago. La suscripción se activa en cuanto Stripe lo confirme.")}`,
      cancel_url: `${origen}/suscripcion?error=${encodeURIComponent("No se completó el pago.")}`,
    });
    return { ok: true, url: sesion.url };
  } catch (e) {
    console.error("Suscripción: no se pudo iniciar el pago", e);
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
  latest_invoice?: string | null;
  metadata?: { condominio_id?: string; plan?: string; periodicidad?: string };
  items: { data: { id: string; current_period_end?: number; price: { unit_amount: number | null; product: string; recurring?: { interval?: string } | null } }[] };
};

/** Suscripciones de un cliente que siguen vivas en Stripe (lo que manda Stripe, no lo que dice la base). */
async function suscripcionesVivasEnStripe(cliente: string): Promise<SubStripe[]> {
  const r = await stripe<{ data: SubStripe[] }>("GET", `/subscriptions?customer=${encodeURIComponent(cliente)}&status=all&limit=20`);
  return (r.data ?? []).filter((s) => VIVA.includes(s.status));
}

/** Cierra los pagos de suscripción que el cliente dejó abiertos, para que solo se pueda pagar el más reciente. */
async function caducarPagosAbiertos(cliente: string): Promise<void> {
  const r = await stripe<{ data: { id: string }[] }>("GET", `/checkout/sessions?customer=${encodeURIComponent(cliente)}&status=open&limit=20`);
  for (const s of r.data ?? []) {
    try {
      await stripe("POST", `/checkout/sessions/${encodeURIComponent(s.id)}/expire`);
    } catch (e) {
      // Si se acaba de pagar ya no se puede cerrar; la revisión de suscripciones vivas que sigue lo detecta.
      console.error("Suscripción: no se pudo cerrar un pago abierto", s.id, e);
    }
  }
}

/** Pago (PaymentIntent) con que se cubrió una factura, o null si no se cobró nada. Sirve con versiones de la API viejas y nuevas. */
async function pagoDeFactura(facturaId: string): Promise<string | null> {
  const f = await stripe<{ amount_paid: number; payment_intent?: string | null }>("GET", `/invoices/${encodeURIComponent(facturaId)}`);
  if (!(f.amount_paid > 0)) return null;
  if (typeof f.payment_intent === "string") return f.payment_intent;
  const pagos = await stripe<{ data: { status: string; payment?: { payment_intent?: string } }[] }>("GET", `/invoice_payments?invoice=${encodeURIComponent(facturaId)}`);
  return pagos.data?.find((p) => p.status === "paid" && p.payment?.payment_intent)?.payment?.payment_intent ?? null;
}

/**
 * Una segunda suscripción del mismo condominio (dos pagos abiertos a la vez) se anula: se reembolsa lo que cobró y se
 * cancela. Primero el reembolso y después la cancelación, para que un reintento del aviso termine lo que faltó.
 */
async function anularDuplicada(sub: SubStripe, condominioId: string): Promise<void> {
  console.error("Suscripción duplicada: se reembolsa y se cancela", { condominioId, suscripcion: sub.id });
  const pago = sub.latest_invoice ? await pagoDeFactura(sub.latest_invoice) : null;
  if (pago) {
    const pi = await stripe<{ latest_charge?: { refunded?: boolean } | string | null }>("GET", `/payment_intents/${encodeURIComponent(pago)}?expand[]=latest_charge`);
    const cargo = typeof pi.latest_charge === "object" ? pi.latest_charge : null;
    if (!cargo?.refunded) {
      await stripe(
        "POST",
        "/refunds",
        { payment_intent: pago, reason: "duplicate", "metadata[condominio_id]": condominioId, "metadata[suscripcion_duplicada]": sub.id },
        `reembolso-duplicada-${sub.id}`,
      );
    }
  }
  if (sub.status !== "canceled") await stripe("DELETE", `/subscriptions/${encodeURIComponent(sub.id)}`);
}

/** Lee una suscripción en Stripe; null si ya no existe (por ejemplo, datos de prueba borrados). */
async function leerEnStripe(subId: string): Promise<SubStripe | null> {
  try {
    return await stripe<SubStripe>("GET", `/subscriptions/${encodeURIComponent(subId)}`);
  } catch (e) {
    if (e instanceof ErrorStripe && e.estatus === 404) return null;
    throw e;
  }
}

/**
 * Prueba gratis (tabla altas_prueba, alta por cuenta propia): si el condominio entró por la prueba, pagar lo vuelve
 * cliente y su prueba deja de vencer. Devuelve true si la prueba ya había vencido, porque entonces la suspensión del
 * condominio fue por la prueba y se puede levantar. Si la tabla aún no existe en la base, no hace nada.
 */
async function convertirPrueba(condominioId: string): Promise<boolean> {
  const db = adminClient();
  const sinTabla = (codigo?: string) => codigo === "PGRST205" || codigo === "42P01";
  const { data, error } = await db.from("altas_prueba").select("id, estado").eq("condominio_id", condominioId).in("estado", ["activa", "vencida"]);
  if (error) {
    if (sinTabla(error.code)) return false;
    throw new Error(`No se pudo leer la prueba gratis: ${error.message}`);
  }
  if (!data?.length) return false;
  const { error: e2 } = await db.from("altas_prueba").update({ estado: "convertida" }).in("id", data.map((p) => p.id));
  if (e2) throw new Error(`No se pudo marcar la prueba como convertida: ${e2.message}`);
  return data.some((p) => p.estado === "vencida");
}

/**
 * Lee la suscripción en Stripe y deja el condominio como corresponde. Se usa con cada aviso del webhook:
 * como siempre se consulta el estado actual en Stripe, no importa el orden ni si un aviso llega repetido.
 * Si llega una segunda suscripción que cobra mientras la registrada sigue viva, la segunda se reembolsa y se cancela.
 */
export async function sincronizarSuscripcion(subId: string, intento = 0): Promise<{ ok: boolean; estado?: string }> {
  const sub = await stripe<SubStripe>("GET", `/subscriptions/${encodeURIComponent(subId)}`);
  const condominioId = sub.metadata?.condominio_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(condominioId)) return { ok: false };

  const db = adminClient();
  const actual = await leerSuscripcion(condominioId);
  if (!actual) return { ok: false };
  const registrada = actual.stripe_subscription_id;

  if (registrada !== sub.id) {
    // Un aviso de otra suscripción que ya no cobra (por ejemplo, una anterior cancelada) no toca a la vigente.
    if (!CON_ACCESO.includes(sub.status)) return { ok: true, estado: actual.estado };
    // Esta sí cobra. Si la registrada sigue viva en Stripe, esta es una duplicada: se reembolsa y se cancela.
    const vigente = registrada ? await leerEnStripe(registrada) : null;
    if (vigente && VIVA.includes(vigente.status)) {
      await anularDuplicada(sub, condominioId);
      return { ok: true, estado: "duplicada" };
    }
    // El cliente de Stripe debe ser el que este condominio tiene registrado.
    if (actual.stripe_customer_id !== sub.customer) {
      console.error("Suscripción de un cliente distinto al registrado; no se aplica", { condominioId, suscripcion: sub.id });
      return { ok: false };
    }
    // Ocupa el lugar solo si nadie lo tomó en este instante (dos avisos de dos suscripciones a la vez).
    const base = db.from("suscripciones").update({ stripe_subscription_id: sub.id, actualizado_en: new Date().toISOString() }).eq("condominio_id", condominioId);
    const { data: tomada, error } = await (registrada ? base.eq("stripe_subscription_id", registrada) : base.is("stripe_subscription_id", null)).select("condominio_id");
    if (error) throw new Error(`No se pudo registrar la suscripción: ${error.message}`);
    if (!tomada?.length) {
      // Otro aviso ganó: se vuelve a evaluar contra la que quedó registrada (que ahora sí sigue viva).
      if (intento >= 3) throw new Error("La suscripción cambió varias veces seguidas; Stripe reintentará el aviso.");
      return sincronizarSuscripcion(subId, intento + 1);
    }
  } else if (actual.stripe_customer_id !== sub.customer) {
    return { ok: false };
  }

  const item = sub.items.data[0];
  const fin = item?.current_period_end ?? sub.current_period_end ?? null;
  const fila: Record<string, unknown> = {
    stripe_subscription_id: sub.id,
    estado: sub.status,
    plan: sub.metadata?.plan ?? actual.plan,
    periodicidad: periodicidadDe(sub),
    monto: item?.price.unit_amount != null ? item.price.unit_amount / 100 : actual.monto,
    periodo_fin: fin ? new Date(fin * 1000).toISOString() : null,
    cancelar_al_final: sub.cancel_at_period_end || !!sub.cancel_at,
    actualizado_en: new Date().toISOString(),
  };

  const { data: condo } = await db.from("condominios").select("estatus").eq("id", condominioId).single();
  if (CON_ACCESO.includes(sub.status)) {
    // Si entró por la prueba gratis, ya es cliente: su prueba deja de vencer.
    const pruebaVencida = await convertirPrueba(condominioId);
    // Se levanta sola la suspensión por falta de pago o por prueba vencida; una suspensión hecha a mano se queda.
    if ((actual.suspendido_por_pago || pruebaVencida) && condo?.estatus === "suspendido") {
      await db.from("condominios").update({ estatus: "activo" }).eq("id", condominioId);
    }
    fila.suspendido_por_pago = false;
  } else if (SIN_ACCESO.includes(sub.status) && condo?.estatus === "activo") {
    await db.from("condominios").update({ estatus: "suspendido" }).eq("id", condominioId);
    fila.suspendido_por_pago = true;
  }
  await db.from("suscripciones").update(fila).eq("condominio_id", condominioId);
  return { ok: true, estado: sub.status };
}

/** Cancela al final del periodo ya pagado (el condominio conserva el acceso hasta esa fecha) o reanuda. */
export async function cancelarAlFinal(condominioId: string, cancelar: boolean): Promise<Resultado> {
  const s = await leerSuscripcion(condominioId);
  if (!suscripcionesConfiguradas() || !s?.stripe_subscription_id || !suscripcionViva(s)) return { ok: false, error: "No hay una suscripción activa." };
  try {
    await stripe("POST", `/subscriptions/${s.stripe_subscription_id}`, { cancel_at_period_end: cancelar ? "true" : "false" });
    await sincronizarSuscripcion(s.stripe_subscription_id);
    return { ok: true };
  } catch (e) {
    console.error("Suscripción: no se pudo cambiar la cancelación", e);
    return { ok: false, error: "Stripe no aceptó el cambio. Intenta de nuevo." };
  }
}

/** Cancela de inmediato (solo el Panel maestro). El condominio queda suspendido en cuanto Stripe lo confirma. */
export async function cancelarAhora(condominioId: string): Promise<Resultado> {
  const s = await leerSuscripcion(condominioId);
  if (!suscripcionesConfiguradas() || !s?.stripe_subscription_id || !suscripcionViva(s)) return { ok: false, error: "No hay una suscripción activa." };
  try {
    await stripe("DELETE", `/subscriptions/${s.stripe_subscription_id}`);
    await sincronizarSuscripcion(s.stripe_subscription_id);
    return { ok: true };
  } catch (e) {
    console.error("Suscripción: no se pudo cancelar", e);
    return { ok: false, error: "Stripe no aceptó la cancelación. Intenta de nuevo." };
  }
}

/** Portal de Stripe para que la administración cambie su tarjeta o descargue sus recibos. */
export async function portalDePago(condominioId: string, origen: string): Promise<Resultado> {
  const s = await leerSuscripcion(condominioId);
  if (!suscripcionesConfiguradas() || !s?.stripe_customer_id) return { ok: false, error: "Aún no hay datos de pago para este condominio." };
  try {
    const p = await stripe<{ url: string }>("POST", "/billing_portal/sessions", { customer: s.stripe_customer_id, return_url: `${origen}/suscripcion`, locale: "es" });
    return { ok: true, url: p.url };
  } catch (e) {
    console.error("Suscripción: no se pudo abrir el portal", e);
    return { ok: false, error: "No se pudo abrir el portal de Stripe. Falta guardar su configuración en el panel de Stripe." };
  }
}

/**
 * Ajusta la suscripción viva de un condominio al plan y precio actuales. El nuevo monto se cobra desde
 * el siguiente periodo, sin prorrateo. Devuelve si hubo cambio o por qué no se pudo.
 */
export async function ajustarPrecio(condominioId: string): Promise<"sin_cambio" | "ajustado" | "sin_suscripcion" | "a_la_medida" | "error"> {
  const s = await leerSuscripcion(condominioId);
  if (!suscripcionesConfiguradas() || !s?.stripe_subscription_id || !suscripcionViva(s)) return "sin_suscripcion";
  const { data: condo } = await adminClient().from("condominios").select("plan").eq("id", condominioId).single();
  const plan = condo ? await planDe(condo.plan) : null;
  if (!plan || plan.precio === null || plan.precio <= 0) return "a_la_medida";
  try {
    const sub = await stripe<SubStripe>("GET", `/subscriptions/${s.stripe_subscription_id}`);
    const periodicidad = periodicidadDe(sub);
    const precio = precioDe(plan, periodicidad);
    // Un plan sin precio anual deja la suscripción anual con su precio actual (se avisa al superadministrador).
    if (precio === null) return "a_la_medida";
    const producto = await productoDe(plan);
    const item = sub.items.data[0];
    if (item && item.price.unit_amount === centavosConIva(precio) && item.price.product === producto && sub.metadata?.plan === plan.clave) return "sin_cambio";
    if (item) {
      await stripe("POST", `/subscription_items/${item.id}`, { ...precioEnLinea("price_data", producto, precio, periodicidad), proration_behavior: "none" });
    }
    await stripe("POST", `/subscriptions/${sub.id}`, { "metadata[plan]": plan.clave, "metadata[periodicidad]": periodicidad });
    await sincronizarSuscripcion(sub.id);
    return "ajustado";
  } catch (e) {
    console.error("Suscripción: no se pudo ajustar el precio", condominioId, e);
    return "error";
  }
}

/** Periodicidad real de la suscripción en Stripe (el intervalo del precio manda sobre la etiqueta). */
function periodicidadDe(sub: SubStripe): Periodicidad {
  const intervalo = sub.items.data[0]?.price.recurring?.interval;
  if (intervalo) return intervalo === "year" ? "anual" : "mensual";
  return sub.metadata?.periodicidad === "anual" ? "anual" : "mensual";
}

/** Tras cambiar el precio de un plan: ajusta todas las suscripciones vivas de los condominios con ese plan. */
export async function ajustarPreciosDelPlan(clave: string): Promise<{ ajustadas: number; errores: number }> {
  if (!suscripcionesConfiguradas()) return { ajustadas: 0, errores: 0 };
  const { data } = await adminClient().from("condominios").select("id, suscripciones!inner(estado)").eq("plan", clave);
  let ajustadas = 0;
  let errores = 0;
  for (const c of data ?? []) {
    const r = await ajustarPrecio(c.id);
    if (r === "ajustado") ajustadas++;
    if (r === "error") errores++;
  }
  return { ajustadas, errores };
}
