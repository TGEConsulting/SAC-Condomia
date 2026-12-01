import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import type { ConfigStripe } from "@/lib/pagos-config";

const API = "https://api.stripe.com/v1";

/** Tarifa de Stripe México (tarjeta): 3.6 % + $3.00 MXN, más IVA de 16 % sobre la comisión. Se puede cambiar por condominio con comision_pct y comision_fija. */
const PCT_DEFECTO = 3.6;
const FIJA_DEFECTO = 3;
const IVA = 0.16;

/** Comisión que se suma al residente para que, descontada la de Stripe, al condominio le lleguen los `saldo` pesos completos. */
export function comisionStripe(saldo: number, cfg?: Pick<ConfigStripe, "comision_pct" | "comision_fija">): number {
  const pct = (cfg?.comision_pct ?? PCT_DEFECTO) / 100;
  const fija = cfg?.comision_fija ?? FIJA_DEFECTO;
  const total = (saldo + fija * (1 + IVA)) / (1 - pct * (1 + IVA));
  return Math.ceil((total - saldo) * 100) / 100;
}

/** Crea una sesión de Stripe Checkout con la cuenta del condominio: tarjeta, OXXO y SPEI (transferencia bancaria). `monto` es lo que paga el residente (cuota + comisión). */
export async function crearSesionStripe(
  o: { pagoId: string; titulo: string; monto: number; correo?: string | null; origen: string },
  cfg: ConfigStripe,
): Promise<{ id: string; url: string } | null> {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("client_reference_id", o.pagoId);
  f.set("metadata[pago_id]", o.pagoId);
  f.set("payment_intent_data[metadata][pago_id]", o.pagoId);
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", "mxn");
  f.set("line_items[0][price_data][unit_amount]", String(Math.round(o.monto * 100)));
  f.set("line_items[0][price_data][product_data][name]", o.titulo.slice(0, 250));
  // Tarjeta, OXXO y SPEI. OXXO y SPEI deben estar habilitados en la cuenta de Stripe del condominio.
  f.set("payment_method_types[0]", "card");
  f.set("payment_method_types[1]", "oxxo");
  f.set("payment_method_types[2]", "customer_balance");
  f.set("payment_method_options[customer_balance][funding_type]", "bank_transfer");
  f.set("payment_method_options[customer_balance][bank_transfer][type]", "mx_bank_transfer");
  f.set("payment_method_options[oxxo][expires_after_days]", "3");
  f.set("customer_creation", "always");
  f.set("success_url", `${o.origen}/residente/perfil?pago=ok`);
  f.set("cancel_url", `${o.origen}/residente/perfil?pago=error`);
  if (o.correo) f.set("customer_email", o.correo);
  const r = await fetch(`${API}/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.secret_key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  });
  if (!r.ok) return null;
  const s = await r.json();
  return s?.id && s?.url ? { id: String(s.id), url: String(s.url) } : null;
}

/** Verifica la firma `Stripe-Signature` (HMAC-SHA256 del texto «tiempo.cuerpo») y rechaza avisos con más de 5 minutos. */
export function firmaStripeValida(cuerpo: string, cabecera: string | null, secreto: string): boolean {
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

/** Aplica a la cuota un pago de Stripe ya confirmado. El pago debe ser de este condominio. Idempotente por referencia. */
export async function conciliarSesionStripe(s: SesionStripe, condominioId: string): Promise<{ ok: boolean; estado?: string }> {
  const pagoId = s.metadata?.pago_id ?? s.client_reference_id ?? null;
  if (!pagoId) return { ok: false };
  const db = adminClient();
  const { data: pago } = await db.from("pagos").select("*").eq("id", pagoId).eq("condominio_id", condominioId).eq("proveedor", "stripe").maybeSingle();
  if (!pago) return { ok: false };
  if (pago.estado === "aprobado") return { ok: true, estado: "aprobado" }; // un aviso tardío no deshace un pago ya aplicado

  const ahora = new Date().toISOString();
  let estado = s.payment_status === "paid" ? "aprobado" : "pendiente";
  let detalle: string | null = null;
  const monto = (s.amount_total ?? 0) / 100;
  // Lo cobrado es la cuota más la comisión de Stripe; a la cuota se abona solo la parte de la cuota
  const esperado = Number(pago.monto) + Number(pago.comision ?? 0);
  if (estado === "aprobado" && (s.currency !== "mxn" || Math.abs(monto - esperado) > 0.009)) {
    estado = "revisar";
    detalle = `El monto o la moneda no coinciden (${monto} ${s.currency})`;
  }
  if (estado === "aprobado") {
    const { error } = await db.rpc("abono_en_linea", {
      p_cuota: pago.cuota_id,
      p_monto: Number(pago.monto),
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
