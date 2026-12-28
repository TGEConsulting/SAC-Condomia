/**
 * Envío de correo con Resend (https://resend.com). Se activa solo si RESEND_API_KEY está definida
 * en el entorno del servidor; sin ella, los recordatorios quedan «pendiente de envío».
 * RESEND_FROM debe pertenecer a un dominio verificado en Resend.
 */
const PIE_MARCA = `<div style="font-family:Arial,sans-serif;max-width:520px;margin-top:20px;padding-top:12px;border-top:1px solid #d9e2ee"><img src="${process.env.NEXT_PUBLIC_SITE_URL ?? "https://condomia.mx"}/logo.png" width="40" height="48" alt="SAC Condomia" style="vertical-align:middle"> <span style="font-size:12px;color:#3b4660">SAC Condomia · una solución de TGE Consulting</span></div>`;

export const correoConfigurado = () => !!process.env.RESEND_API_KEY;

export async function enviarCorreo(
  para: string[],
  asunto: string,
  html: string,
  adjuntos?: { filename: string; content: string }[],
  /** A quién le llega si el destinatario contesta (el remitente no tiene buzón). */
  responderA?: string[],
): Promise<{ ok: boolean; detalle?: string }> {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return { ok: false, detalle: "Falta configurar RESEND_API_KEY" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? "SAC Condomia <onboarding@resend.dev>",
        to: para,
        subject: asunto,
        html: html + PIE_MARCA,
        ...(adjuntos?.length ? { attachments: adjuntos } : {}),
        ...(responderA?.length ? { reply_to: responderA } : {}),
      }),
    });
    if (!r.ok) return { ok: false, detalle: `Resend respondió ${r.status}` };
    return { ok: true };
  } catch {
    return { ok: false, detalle: "No se pudo conectar con el servicio de correo" };
  }
}

export const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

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
    <p style="font-size:12px;color:#3b4660">Si ya realizaste el pago, ignora este mensaje. Enviado por SAC Condomia.</p></div>`;
  return { asunto, html };
}

export const URL_SITIO = process.env.NEXT_PUBLIC_SITE_URL ?? "https://condomia.mx";

/** Estado de cuenta del banco (PDF adjunto) para quien firmó el aviso de privacidad del condominio. */
export function plantillaEstadoBancario(o: { condominio: string; nombre: string; periodo: string; unidades: string[] }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>Te enviamos adjunto el <strong>estado de cuenta bancario de ${escapar(o.periodo)}</strong> del condominio${o.unidades.length ? ` (unidad${o.unidades.length > 1 ? "es" : ""} ${escapar(o.unidades.join(", "))})` : ""}, conforme al aviso de privacidad que firmaste.</p>
    <p>También puedes consultarlo, junto con los anteriores, en <a href="${URL_SITIO}/residente/estados-bancarios">${URL_SITIO}</a>.</p>
    <p style="font-size:12px;color:#3b4660">Este documento puede contener datos de otros condóminos y de proveedores. Úsalo solo para transparencia y verificación de la administración; no lo difundas ni lo compartas. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `Estado de cuenta bancario · ${o.periodo} · ${o.condominio}`, html };
}

/** Recordatorio de pago del fondo de reserva y aviso de que los servicios se suspenden si no se regulariza. */
export function plantillaRecordatorioFondo(o: { condominio: string; nombre: string; unidad: string; saldo: number; suspendida: boolean; limite: string | null }) {
  const saldo = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(o.saldo);
  const cuerpo = o.suspendida
    ? `Tu unidad <strong>${escapar(o.unidad)}</strong> tiene un saldo de <strong>${saldo}</strong> del fondo de reserva y, por ese motivo, sus <strong>reservaciones, pases de visita y paquetería están suspendidos</strong>. Se reactivan en cuanto regularices tu pago.`
    : `Tu unidad <strong>${escapar(o.unidad)}</strong> tiene un saldo de <strong>${saldo}</strong> del fondo de reserva. Págalo${o.limite ? ` <strong>a más tardar el ${escapar(o.limite)}</strong>` : " a la brevedad"} para <strong>evitar que se suspendan las reservaciones, los pases de visita y la paquetería</strong> de tu unidad.`;
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>${cuerpo}</p>
    <p>Encuentras los datos para pagar y puedes avisar tu pago con tu comprobante en <a href="${URL_SITIO}/residente/perfil">${URL_SITIO}</a> (pestaña Cuenta).</p>
    <p style="font-size:12px;color:#3b4660">Si ya pagaste o tienes un convenio de pago con la administración, ignora este mensaje. Cualquier duda o aclaración, favor de reportarla a Administración. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `${o.suspendida ? "Servicios suspendidos" : "Evita la suspensión de tus servicios"} · Fondo de reserva · Unidad ${o.unidad}`, html };
}

/** Recordatorio de pago con el desglose por concepto (cuota ordinaria, extraordinaria, fondo de reserva). */
export function plantillaRecordatorioPago(o: { condominio: string; nombre: string; unidad: string; conceptos: { nombre: string; saldo: number }[]; suspendida: boolean; limite: string | null }) {
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const lista = o.conceptos.map((c) => `<li>${escapar(c.nombre)}: <strong>${mxn.format(c.saldo)}</strong></li>`).join("");
  const cierre = o.suspendida
    ? `Por ese motivo, las <strong>reservaciones, pases de visita y paquetería de tu unidad están suspendidos</strong>. Se reactivan en cuanto regularices tu pago.`
    : `Págalo${o.limite ? ` <strong>a más tardar el ${escapar(o.limite)}</strong>` : " a la brevedad"} para <strong>evitar que se suspendan las reservaciones, los pases de visita y la paquetería</strong> de tu unidad.`;
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>Tu unidad <strong>${escapar(o.unidad)}</strong> tiene saldo pendiente:</p>
    <ul>${lista}</ul>
    <p>${cierre}</p>
    <p>Encuentras los datos para pagar y puedes avisar tu pago con tu comprobante en <a href="${URL_SITIO}/residente/perfil">${URL_SITIO}</a> (pestaña Cuenta).</p>
    <p style="font-size:12px;color:#3b4660">Si ya pagaste o tienes un convenio de pago con la administración, ignora este mensaje. Cualquier duda o aclaración, favor de reportarla a Administración. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `${o.suspendida ? "Servicios suspendidos" : "Recordatorio de pago"} · ${o.conceptos.map((c) => c.nombre).join(", ")} · Unidad ${o.unidad}`, html };
}

/** Respuesta de la administración a una incidencia. */
export function plantillaRespuestaIncidencia(o: { condominio: string; nombre: string; numero: number | null; categoria: string; respuesta: string; destino: string }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>La administración respondió a tu incidencia${o.numero ? ` <strong>#${o.numero}</strong>` : ""} (${escapar(o.categoria)}):</p>
    <p style="background:#eef3f8;border-left:4px solid #132c4b;padding:10px 12px;white-space:pre-line">${escapar(o.respuesta)}</p>
    <p style="margin:16px 0"><a href="${URL_SITIO}${o.destino}" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Ver y responder</a></p>
    <p style="font-size:12px;color:#3b4660">Enviado por SAC Condomia. Entra con tu cuenta para ver el seguimiento.</p></div>`;
  return { asunto: `Respuesta a tu incidencia${o.numero ? ` #${o.numero}` : ""} · ${o.condominio}`, html };
}

/** Aviso de multa a la unidad, con el motivo que redactó la administración. */
export function plantillaMulta(o: { condominio: string; nombre: string; unidad: string; monto: number; vence: string; motivo: string; numero: number | null; copiaAdmin?: boolean }) {
  const monto = o.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    ${o.copiaAdmin ? '<p style="background:#fde9c8;padding:8px 12px"><strong>Copia para la administración.</strong> Este es el aviso que recibió la unidad multada.</p>' : ""}
    <p>La administración aplicó una <strong>multa de ${monto}</strong> a la unidad <strong>${escapar(o.unidad)}</strong>${o.numero ? ` por la incidencia #${o.numero}` : ""}. Fecha límite de pago: <strong>${escapar(o.vence)}</strong>.</p>
    <p style="margin:12px 0 4px"><strong>Motivo:</strong></p>
    <p style="background:#eef3f8;border-left:4px solid #132c4b;padding:10px 12px;white-space:pre-line;margin-top:0">${escapar(o.motivo)}</p>
    <p>Se adjunta la notificación de la multa en PDF.</p>
    <p style="margin:16px 0"><a href="${URL_SITIO}${o.copiaAdmin ? "/admin/incidencias" : "/residente/perfil"}" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">${o.copiaAdmin ? "Ver incidencias" : "Ver mi estado de cuenta"}</a></p>
    <p style="font-size:12px;color:#3b4660">Enviado por SAC Condomia. Si tienes dudas sobre esta multa, comunícate con la administración de tu condominio.</p></div>`;
  return { asunto: `${o.copiaAdmin ? "Copia: multa" : "Multa"} a la unidad ${o.unidad} · ${o.condominio}`, html };
}

/** Recordatorio de firma del aviso de privacidad de estados de cuenta. */
export function plantillaFirmaAviso(o: { condominio: string; nombre: string; unidades: string[] }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>Para que recibas cada mes por correo el <strong>estado de cuenta del banco</strong> del condominio y puedas consultar los anteriores, necesitamos que leas y firmes el <strong>Aviso de Privacidad – Estados de Cuenta</strong>${o.unidades.length ? ` (unidad${o.unidades.length > 1 ? "es" : ""} ${escapar(o.unidades.join(", "))})` : ""}.</p>
    <p style="margin:16px 0"><a href="${URL_SITIO}/residente/aviso" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Leer y firmar el aviso</a></p>
    <p style="font-size:12px;color:#3b4660">Entra con tu cuenta de SAC Condomia; la firma se hace con el dedo o el mouse y toma un minuto. Si aún no tienes cuenta, pide tu invitación a la administración. Si ya firmaste, ignora este mensaje.</p></div>`;
  return { asunto: `Firma el aviso de privacidad · ${o.condominio}`, html };
}

/** Invitación para crear la cuenta; un enlace por unidad. */
export function plantillaInvitacion(o: { condominio: string; nombre: string; unidades: { unidad: string; codigo: string }[]; dias: number }) {
  const enlaces = o.unidades
    .map(
      (u) =>
        `<p style="margin:12px 0"><a href="${URL_SITIO}/registro?codigo=${encodeURIComponent(u.codigo)}" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Crear mi cuenta · Unidad ${escapar(u.unidad)}</a></p>
         <p style="font-size:12px;color:#3b4660;margin:0">Si el botón no abre, entra a ${URL_SITIO}/registro y escribe el código <strong>${escapar(u.codigo)}</strong>.</p>`,
    )
    .join("");
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>La administración de ${escapar(o.condominio)} te invita a <strong>SAC Condomia</strong>, donde podrás consultar tu estado de cuenta, los datos para pagar tu cuota, avisos y reservaciones.</p>
    ${enlaces}
    <p style="background:#fff4d6;border:1px solid #e0c36a;padding:10px 12px;margin:16px 0"><strong>Al entrar, te pediremos completar tus datos:</strong> un número de teléfono y/o celular, e indicar si eres <strong>propietario</strong> o <strong>residente</strong> de la unidad. Solo toma un minuto y nos permite avisarte de lo importante.</p>
    <p style="font-size:12px;color:#3b4660">La invitación vence en ${o.dias} días. Si no esperabas este correo, puedes ignorarlo. Enviado por SAC Condomia, una solución de TGE Consulting.</p></div>`;
  return { asunto: `Te invitamos a SAC Condomia · ${o.condominio}`, html };
}

/** Envío masivo: hasta 100 correos por llamada (cada destinatario recibe el suyo, sin ver a los demás). */
export async function enviarCorreosEnLote(items: { para: string; asunto: string; html: string }[], responderA?: string[]): Promise<{ enviados: number; fallidos: number; sinRespuesta: number }> {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return { enviados: 0, fallidos: items.length, sinRespuesta: 0 };
  let enviados = 0;
  // De los fallidos, los que quizá sí salieron: el servicio no contestó o falló de su lado.
  let sinRespuesta = 0;
  for (let i = 0; i < items.length; i += 100) {
    const lote = items.slice(i, i + 100);
    try {
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
        body: JSON.stringify(
          lote.map((m) => ({ from: process.env.RESEND_FROM ?? "SAC Condomia <onboarding@resend.dev>", to: [m.para], subject: m.asunto, html: m.html + PIE_MARCA, ...(responderA?.length ? { reply_to: responderA } : {}) })),
        ),
      });
      if (r.ok) enviados += lote.length;
      else if (r.status >= 500) sinRespuesta += lote.length;
    } catch {
      sinRespuesta += lote.length;
    }
  }
  return { enviados, fallidos: items.length - enviados, sinRespuesta };
}

/** Comunicado de la administración enviado por correo a los usuarios del condominio. */
export function plantillaComunicado(o: { condominio: string; nombre: string; titulo: string; cuerpo: string | null; imagenUrl?: string | null }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p><strong>${escapar(o.titulo)}</strong></p>
    ${o.imagenUrl ? `<p style="margin:12px 0"><img src="${escapar(o.imagenUrl)}" alt="${escapar(o.titulo)}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:8px"></p>` : ""}
    ${o.cuerpo ? `<p style="white-space:pre-line">${escapar(o.cuerpo)}</p>` : ""}
    <p style="margin:16px 0"><a href="${URL_SITIO}/residente/comunidad" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Abrir la aplicación</a></p>
    <p style="font-size:12px;color:#3b4660">Comunicado de la administración de ${escapar(o.condominio)}. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `${o.titulo} · ${o.condominio}`, html };
}

/** Aviso de una encuesta nueva: invita a entrar a la aplicación a completarla. */
export function plantillaEncuesta(o: { condominio: string; nombre: string; titulo: string; minutos?: number; cierra?: string | null; id: string }) {
  const tiempo = o.minutos ? ` Toma unos ${o.minutos} minutos.` : "";
  const cierre = o.cierra ? ` Puedes responderla hasta el <strong>${escapar(o.cierra)}</strong>.` : "";
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(o.condominio)}</h2>
    <p>Hola ${escapar(o.nombre)},</p>
    <p>La administración publicó una nueva encuesta para los residentes: <strong>${escapar(o.titulo)}</strong>. Tu opinión ayuda a definir las prioridades del condominio.${tiempo}${cierre}</p>
    <p style="margin:16px 0"><a href="${URL_SITIO}/residente/cuestionario/${encodeURIComponent(o.id)}" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Entrar a la aplicación y responder</a></p>
    <p style="font-size:12px;color:#3b4660">Entra con tu cuenta de SAC Condomia y la encuesta aparece también en la sección Comunidad. Tus respuestas se presentan de forma agregada. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `Nueva encuesta · ${o.titulo} · ${o.condominio}`, html };
}
