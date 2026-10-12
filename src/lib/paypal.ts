import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import type { ConfigPaypal } from "@/lib/pagos-config";

type Modo = "prueba" | "produccion";
type Acceso = { cfg: ConfigPaypal; modo: Modo };

const base = (modo: Modo) => (modo === "produccion" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

async function token({ cfg, modo }: Acceso): Promise<string | null> {
  const r = await fetch(`${base(modo)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.client_id}:${cfg.secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) return null;
  const j = await r.json();
  return typeof j.access_token === "string" ? j.access_token : null;
}

async function api(acceso: Acceso, ruta: string, init: RequestInit = {}) {
  const t = await token(acceso);
  if (!t) return null;
  return fetch(`${base(acceso.modo)}${ruta}`, { ...init, headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
}

/** Crea la orden con la cuenta del condominio y devuelve la dirección de PayPal donde el residente aprueba el pago. */
export async function crearOrdenPaypal(o: { pagoId: string; titulo: string; monto: number; origen: string }, acceso: Acceso): Promise<{ id: string; url: string } | null> {
  const r = await api(acceso, "/v2/checkout/orders", {
    method: "POST",
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{ custom_id: o.pagoId, description: o.titulo.slice(0, 127), amount: { currency_code: "MXN", value: o.monto.toFixed(2) } }],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "SAC Condomia",
            locale: "es-MX",
            user_action: "PAY_NOW",
            return_url: `${o.origen}/residente/perfil?proveedor=paypal`,
            cancel_url: `${o.origen}/residente/perfil?pago=error`,
          },
        },
      },
    }),
  });
  if (!r || !r.ok) return null;
  const j = await r.json();
  const url = (j.links as { rel: string; href: string }[] | undefined)?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  return j.id && url ? { id: String(j.id), url } : null;
}

/**
 * Al volver de PayPal: captura la orden aprobada (el cobro ocurre aquí) y aplica el pago a la cuota.
 * Solo atiende órdenes del usuario que regresa y de su condominio. Idempotente: si ya se capturó, no vuelve a cobrar.
 */
export async function conciliarOrdenPaypal(ordenId: string, userId: string, condominioId: string, acceso: Acceso): Promise<{ ok: boolean; estado?: string }> {
  if (!/^[A-Za-z0-9-]{8,40}$/.test(ordenId)) return { ok: false };
  const db = adminClient();
  const { data: pago } = await db
    .from("pagos")
    .select("*")
    .eq("paypal_order_id", ordenId)
    .eq("user_id", userId)
    .eq("condominio_id", condominioId)
    .eq("proveedor", "paypal")
    .maybeSingle();
  if (!pago) return { ok: false };
  if (pago.estado === "aprobado") return { ok: true, estado: "aprobado" };

  let r = await api(acceso, `/v2/checkout/orders/${ordenId}`);
  if (!r || !r.ok) return { ok: false };
  let orden = await r.json();
  if (orden.status === "APPROVED") {
    r = await api(acceso, `/v2/checkout/orders/${ordenId}/capture`, { method: "POST", headers: { "PayPal-Request-Id": `cap-${pago.id}` }, body: "{}" });
    if (!r || !r.ok) {
      await db.from("pagos").update({ estado: "revisar", detalle: "No se pudo capturar el pago en PayPal", actualizado_en: new Date().toISOString() }).eq("id", pago.id);
      return { ok: true, estado: "revisar" };
    }
    orden = await r.json();
  }

  const ahora = new Date().toISOString();
  const unidad = orden.purchase_units?.[0];
  const captura = unidad?.payments?.captures?.[0];
  let estado = "pendiente";
  let detalle: string | null = null;
  if (orden.status === "COMPLETED" && captura?.status === "COMPLETED") {
    estado = "aprobado";
    const monto = Number(captura.amount?.value);
    if (captura.amount?.currency_code !== "MXN" || Math.abs(monto - Number(pago.monto)) > 0.009 || unidad?.custom_id !== pago.id) {
      estado = "revisar";
      detalle = `El monto, la moneda o la referencia no coinciden (${captura.amount?.value} ${captura.amount?.currency_code})`;
    }
  } else if (orden.status === "VOIDED") {
    estado = "cancelado";
  }

  if (estado === "aprobado") {
    const { error } = await db.rpc("abono_en_linea", {
      p_cuota: pago.cuota_id,
      p_monto: Number(captura.amount.value),
      p_referencia: `PP-${captura.id}`,
      p_fecha: ahora.slice(0, 10),
      p_proveedor: "PayPal",
    });
    if (error) {
      estado = "revisar";
      detalle = `No se pudo aplicar a la cuota: ${error.message}`;
    }
  }
  await db.from("pagos").update({ estado, detalle, actualizado_en: ahora }).eq("id", pago.id);
  return { ok: true, estado };
}
