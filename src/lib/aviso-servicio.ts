import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreosEnLote, escapar, URL_SITIO } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";

const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

export type AvisoServicio = {
  titulo: string;
  /** Fecha, hora y lugar en una línea («martes 5 de enero · 09:00 · Alberca»). */
  cuando: string;
  /** Mensaje que escribió la administración (opcional). */
  mensaje: string | null;
};

/**
 * Aviso de un servicio o evento del Programa a los residentes del condominio, por los medios elegidos:
 * notificación en la aplicación (y push) y/o correo a sus cuentas y al directorio de unidades.
 * Recibe el cliente con permisos de servicio: lee perfiles y contactos de todo el condominio.
 */
export async function difundirAvisoServicio(db: SupabaseClient, condo: { id: string; nombre: string }, a: AvisoServicio, medios: { app: boolean; correo: boolean }) {
  if (!medios.app && !medios.correo) return { notificaciones: 0, correos: 0, fallidos: 0 };
  const [{ data: insc }, { data: contactos }] = await Promise.all([
    db.from("inscripciones").select("user_id").eq("condominio_id", condo.id).eq("rol", "residente").eq("estado", "activo"),
    medios.correo ? db.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condo.id).not("correo", "is", null) : Promise.resolve({ data: [] }),
  ]);
  const ids = [...new Set((insc ?? []).map((i) => i.user_id as string))];

  let notificaciones = 0;
  if (medios.app && ids.length) {
    const cuerpo = (a.mensaje ? `${a.mensaje} · ${a.cuando}` : a.cuando).slice(0, 300);
    const { error } = await db.from("notificaciones").insert(ids.map((user_id) => ({ user_id, condominio_id: condo.id, titulo: a.titulo, cuerpo, url: "/residente/servicios" })));
    if (!error) notificaciones = ids.length;
  }
  if (!medios.correo || !correoConfigurado()) return { notificaciones, correos: 0, fallidos: 0 };

  const { data: perfiles } = ids.length ? await db.from("perfiles").select("nombre, correo").in("id", ids) : { data: [] };
  const destinos = new Map<string, string>();
  for (const p of [...(perfiles ?? []), ...(contactos ?? [])]) {
    const dir = String(p.correo ?? "").trim().toLowerCase();
    if (CORREO_OK.test(dir) && !destinos.has(dir)) destinos.set(dir, String(p.nombre ?? ""));
  }
  const { enviados, fallidos } = await enviarCorreosEnLote(
    [...destinos].map(([para, nombre]) => ({ para, asunto: `${a.titulo} · ${condo.nombre}`, html: plantilla(condo.nombre, nombre, a) })),
    await responderA(condo.id),
  );
  return { notificaciones, correos: enviados, fallidos };
}

function plantilla(condominio: string, nombre: string, a: AvisoServicio) {
  return `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(condominio)}</h2>
    <p>Hola ${escapar(nombre)},</p>
    <p><strong>${escapar(a.titulo)}</strong><br>${escapar(a.cuando)}</p>
    ${a.mensaje ? `<p style="white-space:pre-line">${escapar(a.mensaje)}</p>` : ""}
    <p style="margin:16px 0"><a href="${URL_SITIO}/residente/servicios" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Ver el programa</a></p>
    <p style="font-size:12px;color:#3b4660">Aviso del programa de servicios y eventos de ${escapar(condominio)}. Enviado por SAC Condomia.</p></div>`;
}
