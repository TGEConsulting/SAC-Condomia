/**
 * WhatsApp con la API oficial de WhatsApp Business (Meta Cloud API). Se activa solo si existen
 * WHATSAPP_TOKEN, WHATSAPP_PHONE_ID y WHATSAPP_TEMPLATE_RECORDATORIO. Los mensajes que inicia el
 * negocio deben usar una plantilla aprobada por Meta. La plantilla debe tener 4 variables, en este orden:
 * {{1}} nombre, {{2}} concepto, {{3}} saldo, {{4}} fecha de vencimiento.
 */
export const whatsappConfigurado = () =>
  !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID && !!process.env.WHATSAPP_TEMPLATE_RECORDATORIO;

/** Número mexicano de 10 dígitos (o con 52 al inicio) a formato internacional sin «+». */
export function normalizarCelular(texto: string | null): string | null {
  const d = (texto ?? "").replace(/\D/g, "");
  if (d.length === 10) return `52${d}`;
  if (d.length === 12 && d.startsWith("52")) return d;
  if (d.length === 13 && d.startsWith("521")) return `52${d.slice(3)}`;
  return null;
}

export async function enviarWhatsApp(para: string, variables: string[]): Promise<{ ok: boolean; detalle?: string }> {
  if (!whatsappConfigurado()) return { ok: false, detalle: "WhatsApp no está configurado" };
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: para,
        type: "template",
        template: {
          name: process.env.WHATSAPP_TEMPLATE_RECORDATORIO,
          language: { code: process.env.WHATSAPP_TEMPLATE_IDIOMA ?? "es_MX" },
          components: [{ type: "body", parameters: variables.map((text) => ({ type: "text", text })) }],
        },
      }),
    });
    if (!r.ok) return { ok: false, detalle: `WhatsApp respondió ${r.status}` };
    return { ok: true };
  } catch {
    return { ok: false, detalle: "No se pudo conectar con WhatsApp" };
  }
}
