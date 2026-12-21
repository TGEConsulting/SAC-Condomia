import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreosEnLote, plantillaComunicado } from "@/lib/envio";
import { urlImagenComunicado } from "@/lib/fotos";
import { responderA } from "@/lib/responder-a";

const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

type Comunicado = { titulo: string; cuerpo: string | null; imagen_ruta: string | null };

/**
 * Difunde un comunicado a todo el condominio: notificación en la aplicación a cada cuenta activa y,
 * con `correo`, un correo a esas cuentas y a los correos del directorio de unidades (sin repetir).
 * Lo usan los envíos automáticos (comunicado mensual y comunicados programados).
 */
export async function difundirComunicado(db: SupabaseClient, condo: { id: string; nombre: string }, c: Comunicado, { correo = true } = {}) {
  const [{ data: insc }, { data: contactos }] = await Promise.all([
    db.from("inscripciones").select("user_id").eq("condominio_id", condo.id).eq("estado", "activo"),
    correo ? db.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condo.id).not("correo", "is", null) : Promise.resolve({ data: [] }),
  ]);
  const ids = [...new Set((insc ?? []).map((i) => i.user_id as string))];

  if (ids.length) {
    await db.from("notificaciones").insert(ids.map((user_id) => ({ user_id, condominio_id: condo.id, titulo: c.titulo, cuerpo: c.cuerpo ? c.cuerpo.slice(0, 140) : "Entra a la aplicación para leer el comunicado.", url: "/residente/comunidad" })));
  }
  if (!correo || !correoConfigurado()) return { notificaciones: ids.length, correos: 0, fallidos: 0 };

  const { data: perfiles } = ids.length ? await db.from("perfiles").select("nombre, correo").in("id", ids) : { data: [] };
  const destinos = new Map<string, string>();
  for (const p of [...(perfiles ?? []), ...(contactos ?? [])]) {
    const dir = String(p.correo ?? "").trim().toLowerCase();
    if (CORREO_OK.test(dir) && !destinos.has(dir)) destinos.set(dir, String(p.nombre ?? ""));
  }
  const imagenUrl = urlImagenComunicado(c.imagen_ruta);
  const { enviados, fallidos } = await enviarCorreosEnLote(
    [...destinos].map(([para, nombre]) => {
      const m = plantillaComunicado({ condominio: condo.nombre, nombre, titulo: c.titulo, cuerpo: c.cuerpo, imagenUrl });
      return { para, asunto: m.asunto, html: m.html };
    }),
    await responderA(condo.id),
  );
  return { notificaciones: ids.length, correos: enviados, fallidos };
}
