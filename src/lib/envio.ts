/**
 * Envío de correo con Resend (https://resend.com). Se activa solo si RESEND_API_KEY está definida
 * en el entorno del servidor; sin ella, los recordatorios quedan «pendiente de envío».
 * RESEND_FROM debe pertenecer a un dominio verificado en Resend.
 */
export const correoConfigurado = () => !!process.env.RESEND_API_KEY;

export async function enviarCorreo(para: string[], asunto: string, html: string): Promise<{ ok: boolean; detalle?: string }> {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return { ok: false, detalle: "Falta configurar RESEND_API_KEY" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? "TGE Comunidad <onboarding@resend.dev>",
        to: para,
        subject: asunto,
        html,
      }),
    });
    if (!r.ok) return { ok: false, detalle: `Resend respondió ${r.status}` };
    return { ok: true };
  } catch {
    return { ok: false, detalle: "No se pudo conectar con el servicio de correo" };
  }
}

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function plantillaRecordatorio(o: {
  condominio: string;
  unidad: string;
  concepto: string;
  monto: number;
  vence: string;
  tipo: "previo" | "vencida";
}) {
  const monto = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(o.monto);
  const asunto =
    o.tipo === "vencida"
      ? `Cuota vencida · ${o.condominio} · Unidad ${o.unidad}`
      : `Recordatorio de pago · ${o.condominio} · Unidad ${o.unidad}`;
  const cuerpo =
    o.tipo === "vencida"
      ? `Tu cuota de <strong>${escapar(o.concepto)}</strong> por <strong>${monto}</strong> venció el ${escapar(o.vence)}. Te pedimos regularizarla a la brevedad.`
      : `Te recordamos que tu cuota de <strong>${escapar(o.concepto)}</strong> por <strong>${monto}</strong> vence el ${escapar(o.vence)}.`;
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>${cuerpo}</p>
    <p style="font-size:12px;color:#3b4660">Si ya realizaste el pago, ignora este mensaje. Enviado por TGE Comunidad.</p></div>`;
  return { asunto, html };
}
