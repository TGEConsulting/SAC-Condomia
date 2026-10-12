import "server-only";
import { adminClient } from "@/lib/supabase/admin";

/** PayPal necesita PAYPAL_CLIENT_ID, PAYPAL_SECRET y la llave de servicio de Supabase. PAYPAL_ENV=live para producción (por defecto, pruebas). */
export const paypalConfigurado = () => !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);

const base = () => (process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

async function token(): Promise<string | null> {
  const r = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) return null;
  const j = await r.json();
  return typeof j.access_token === "string" ? j.access_token : null;
}

async function api(ruta: string, init: RequestInit = {}) {
  const t = await token();
  if (!t) return null;
  return fetch(`${base()}${ruta}`, { ...init, headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
}

/** Crea la orden y devuelve la dirección de PayPal donde el residente aprueba el pago. */
export async function crearOrdenPaypal(o: { pagoId: string; titulo: string; monto: number; origen: string }): Promise<{ id: string; url: string } | null> {
  const r = await api("/v2/checkout/orders", {
    method: "POST",
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: o.pagoId,
          description: o.titulo.slice(0, 127),
          amount: { currency_code: "MXN", value: o.monto.toFixed(2) },
        },
      ],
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
 * Solo atiende órdenes que pertenecen al usuario que regresa. Idempotente: si ya se capturó, no vuelve a cobrar.
 */
export async function conciliarOrdenPaypal(ordenId: string, userId: string): Promise<{ ok: boolean; estado?: string }> {
  if (!/^[A-Za-z0-9-]{8,40}$/.test(ordenId)) return { ok: false };
  const db = adminClient();
  const { data: pago } = await db.from("pagos").select("*").eq("paypal_order_id", ordenId).eq("user_id", userId).eq("proveedor", "paypal").maybeSingle();
  if (!pago) return { ok: false };
  if (pago.estado === "aprobado") return { ok: true, estado: "aprobado" };

  let r = await api(`/v2/checkout/orders/${ordenId}`);
  if (!r || !r.ok) return { ok: false };
  let orden = await r.json();
  if (orden.status === "APPROVED") {
    r = await api(`/v2/checkout/orders/${ordenId}/capture`, { method: "POST", headers: { "PayPal-Request-Id": `cap-${pago.id}` }, body: "{}" });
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
  } else if (["VOIDED"].includes(orden.status)) {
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
