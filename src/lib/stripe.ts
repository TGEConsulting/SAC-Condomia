import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

const API = "https://api.stripe.com/v1";

/** Stripe necesita la llave secreta, la llave del webhook y la llave de servicio de Supabase. */
export const stripeConfigurado = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Crea una sesión de Stripe Checkout (tarjeta y los otros métodos que tengas activos en tu cuenta, como OXXO o SPEI). */
export async function crearSesionStripe(o: { pagoId: string; titulo: string; monto: number; correo?: string | null; origen: string }): Promise<{ id: string; url: string } | null> {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("client_reference_id", o.pagoId);
  f.set("metadata[pago_id]", o.pagoId);
  f.set("payment_intent_data[metadata][pago_id]", o.pagoId);
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", "mxn");
  f.set("line_items[0][price_data][unit_amount]", String(Math.round(o.monto * 100)));
  f.set("line_items[0][price_data][product_data][name]", o.titulo.slice(0, 250));
  f.set("success_url", `${o.origen}/residente/perfil?pago=ok`);
  f.set("cancel_url", `${o.origen}/residente/perfil?pago=error`);
  if (o.correo) f.set("customer_email", o.correo);
  const r = await fetch(`${API}/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  });
  if (!r.ok) return null;
  const s = await r.json();
  return s?.id && s?.url ? { id: String(s.id), url: String(s.url) } : null;
}

/** Verifica la firma `Stripe-Signature` (HMAC-SHA256 del texto «tiempo.cuerpo») y rechaza avisos con más de 5 minutos. */
export function firmaStripeValida(cuerpo: string, cabecera: string | null): boolean {
  const secreto = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secreto || !cabecera) return false;
  const t = /t=(\d+)/.exec(cabecera)?.[1];
  const firmas = [...cabecera.matchAll(/v1=([a-f0-9]+)/g)].map((m) => m[1]);
  if (!t || !firmas.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const esperado = createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex");
  const a = Buffer.from(esperado);
  return firmas.some((v) => {
    const b = Buffer.from(v);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

type SesionStripe = { id: string; payment_status: string; amount_total: number | null; currency: string | null; payment_intent: string | null; metadata?: { pago_id?: string }; client_reference_id?: string | null };

/** Aplica a la cuota un pago de Stripe ya confirmado. Idempotente por referencia. */
export async function conciliarSesionStripe(s: SesionStripe): Promise<{ ok: boolean; estado?: string }> {
  const pagoId = s.metadata?.pago_id ?? s.client_reference_id ?? null;
  if (!pagoId) return { ok: false };
  const db = adminClient();
  const { data: pago } = await db.from("pagos").select("*").eq("id", pagoId).eq("proveedor", "stripe").maybeSingle();
  if (!pago) return { ok: false };

  if (pago.estado === "aprobado") return { ok: true, estado: "aprobado" }; // un aviso tardío no deshace un pago ya aplicado
  const ahora = new Date().toISOString();
  let estado = s.payment_status === "paid" ? "aprobado" : "pendiente";
  let detalle: string | null = null;
  const monto = (s.amount_total ?? 0) / 100;
  if (estado === "aprobado" && (s.currency !== "mxn" || Math.abs(monto - Number(pago.monto)) > 0.009)) {
    estado = "revisar";
    detalle = `El monto o la moneda no coinciden (${monto} ${s.currency})`;
  }
  if (estado === "aprobado") {
    const { error } = await db.rpc("abono_en_linea", {
      p_cuota: pago.cuota_id,
      p_monto: monto,
      p_referencia: `ST-${s.payment_intent ?? s.id}`,
      p_fecha: ahora.slice(0, 10),
      p_proveedor: "Stripe",
    });
    if (error) {
      estado = "revisar";
      detalle = `No se pudo aplicar a la cuota: ${error.message}`;
    }
  }
  await db.from("pagos").update({ estado, detalle, stripe_session_id: s.id, actualizado_en: ahora }).eq("id", pagoId);
  return { ok: true, estado };
}
