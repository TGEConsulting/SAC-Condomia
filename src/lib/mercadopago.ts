import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

const API = "https://api.mercadopago.com";

/** El pago en línea necesita el token de Mercado Pago y la llave de servicio de Supabase. */
export const pagosConfigurados = () => !!(process.env.MP_ACCESS_TOKEN && process.env.SUPABASE_SERVICE_ROLE_KEY);

const cabeceras = () => ({
  Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
  "Content-Type": "application/json",
});

export async function crearPreferencia(o: {
  pagoId: string;
  titulo: string;
  monto: number;
  correo?: string | null;
  origen: string;
}): Promise<{ id: string; url: string } | null> {
  const https = o.origen.startsWith("https://");
  const r = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: cabeceras(),
    body: JSON.stringify({
      items: [{ id: o.pagoId, title: o.titulo.slice(0, 250), quantity: 1, unit_price: o.monto, currency_id: "MXN" }],
      external_reference: o.pagoId,
      back_urls: {
        success: `${o.origen}/residente/perfil?pago=ok`,
        pending: `${o.origen}/residente/perfil?pago=pendiente`,
        failure: `${o.origen}/residente/perfil?pago=error`,
      },
      // Mercado Pago solo acepta avisos y regreso automático en direcciones públicas con https
      ...(https ? { auto_return: "approved", notification_url: `${o.origen}/api/mercadopago/webhook` } : {}),
      ...(o.correo ? { payer: { email: o.correo } } : {}),
    }),
  });
  if (!r.ok) return null;
  const p = await r.json();
  return p?.id && p?.init_point ? { id: String(p.id), url: String(p.init_point) } : null;
}

/**
 * Consulta el pago directamente a Mercado Pago (fuente de verdad) y concilia la cuota.
 * Es idempotente: se puede llamar desde el aviso (webhook) y desde el regreso del usuario.
 */
export async function conciliarPago(paymentId: string): Promise<{ ok: boolean; estado?: string }> {
  const r = await fetch(`${API}/v1/payments/${encodeURIComponent(paymentId)}`, { headers: cabeceras() });
  if (!r.ok) return { ok: false };
  const p = await r.json();
  const pagoId = typeof p.external_reference === "string" ? p.external_reference : null;
  if (!pagoId) return { ok: false };

  const db = adminClient();
  const { data: pago } = await db.from("pagos").select("*").eq("id", pagoId).maybeSingle();
  if (!pago) return { ok: false };

  const ahora = new Date().toISOString();
  const mapa: Record<string, string> = { approved: "aprobado", rejected: "rechazado", cancelled: "cancelado" };
  let estado = mapa[p.status] ?? (["refunded", "charged_back"].includes(p.status) ? "revisar" : "pendiente");
  let detalle: string | null = null;

  if (estado === "aprobado") {
    if (p.currency_id !== "MXN" || Math.abs(Number(p.transaction_amount) - Number(pago.monto)) > 0.009) {
      estado = "revisar";
      detalle = `El monto o la moneda no coinciden (${p.transaction_amount} ${p.currency_id})`;
    }
  } else if (estado === "revisar") {
    detalle = `Mercado Pago reporta el pago como ${p.status}`;
  }

  await db
    .from("pagos")
    .update({ estado, detalle, mp_payment_id: String(p.id), actualizado_en: ahora })
    .eq("id", pagoId);

  if (estado === "aprobado") {
    await db
      .from("cuotas")
      .update({ estado: "pagada", folio: `MP-${p.id}`, pagada_en: p.date_approved ?? ahora })
      .eq("id", pago.cuota_id)
      .neq("estado", "pagada");
  }
  return { ok: true, estado };
}

/** Valida la firma `x-signature` del aviso cuando MP_WEBHOOK_SECRET está definido. */
export function firmaValida(request: Request, dataId: string): boolean {
  const secreto = process.env.MP_WEBHOOK_SECRET;
  if (!secreto) return true;
  const firma = request.headers.get("x-signature") ?? "";
  const ts = /ts=([^,]+)/.exec(firma)?.[1];
  const v1 = /v1=([a-f0-9]+)/.exec(firma)?.[1];
  const idSolicitud = request.headers.get("x-request-id") ?? "";
  if (!ts || !v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const esperado = createHmac("sha256", secreto).update(`id:${id};request-id:${idSolicitud};ts:${ts};`).digest("hex");
  const a = Buffer.from(esperado);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
