import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import type { ConfigMP } from "@/lib/pagos-config";

const API = "https://api.mercadopago.com";

const cabeceras = (cfg: ConfigMP) => ({
  Authorization: `Bearer ${cfg.access_token}`,
  "Content-Type": "application/json",
});

export async function crearPreferencia(
  o: { pagoId: string; titulo: string; monto: number; correo?: string | null; origen: string; condominioId: string },
  cfg: ConfigMP,
): Promise<{ id: string; url: string } | null> {
  const https = o.origen.startsWith("https://");
  const r = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: cabeceras(cfg),
    body: JSON.stringify({
      items: [{ id: o.pagoId, title: o.titulo.slice(0, 250), quantity: 1, unit_price: o.monto, currency_id: "MXN" }],
      external_reference: o.pagoId,
      back_urls: {
        success: `${o.origen}/residente/perfil?pago=ok`,
        pending: `${o.origen}/residente/perfil?pago=pendiente`,
        failure: `${o.origen}/residente/perfil?pago=error`,
      },
      // Mercado Pago solo acepta avisos y regreso automático en direcciones públicas con https
      ...(https ? { auto_return: "approved", notification_url: `${o.origen}/api/mercadopago/webhook?c=${o.condominioId}` } : {}),
      ...(o.correo ? { payer: { email: o.correo } } : {}),
    }),
  });
  if (!r.ok) return null;
  const p = await r.json();
  return p?.id && p?.init_point ? { id: String(p.id), url: String(p.init_point) } : null;
}

/**
 * Consulta el pago directamente a Mercado Pago (fuente de verdad) con las credenciales del condominio y concilia la cuota.
 * Es idempotente: se puede llamar desde el aviso (webhook) y desde el regreso del usuario.
 */
export async function conciliarPago(paymentId: string, condominioId: string, cfg: ConfigMP): Promise<{ ok: boolean; estado?: string }> {
  const r = await fetch(`${API}/v1/payments/${encodeURIComponent(paymentId)}`, { headers: cabeceras(cfg) });
  if (!r.ok) return { ok: false };
  const p = await r.json();
  const pagoId = typeof p.external_reference === "string" ? p.external_reference : null;
  if (!pagoId) return { ok: false };

  const db = adminClient();
  // El pago debe pertenecer a este condominio: así un aviso no puede tocar cuotas de otro
  const { data: pago } = await db.from("pagos").select("*").eq("id", pagoId).eq("condominio_id", condominioId).eq("proveedor", "mercadopago").maybeSingle();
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

  // El pago aprobado se aplica a la cuota como un abono con folio. La función es idempotente por referencia.
  if (estado === "aprobado") {
    const { error } = await db.rpc("abono_en_linea", {
      p_cuota: pago.cuota_id,
      p_monto: Number(p.transaction_amount),
      p_referencia: `MP-${p.id}`,
      p_fecha: String(p.date_approved ?? ahora).slice(0, 10),
      p_proveedor: "Mercado Pago",
    });
    if (error) {
      estado = "revisar";
      detalle = `No se pudo aplicar a la cuota: ${error.message}`;
    }
  }

  await db
    .from("pagos")
    .update({ estado, detalle, mp_payment_id: String(p.id), actualizado_en: ahora })
    .eq("id", pagoId);
  return { ok: true, estado };
}

/** Valida la firma `x-signature` del aviso con la clave secreta del webhook del condominio (si la tiene). */
export function firmaValida(request: Request, dataId: string, secreto: string | undefined): boolean {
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
