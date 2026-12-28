import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { difundirComunicado } from "@/lib/difusion-comunicado";
import { despacharPush } from "@/lib/push";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Comunicados programados. Vercel Cron la invoca a diario a las 6:00 y a las 9:00 hora de México (ver vercel.json)
 * con `Authorization: Bearer $CRON_SECRET`: publica los comunicados cuya fecha ya llegó, avisa en la
 * aplicación a todas las cuentas activas y, si se pidió, los envía por correo (cuentas y directorio).
 */
export const maxDuration = 300;

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "Envíos no configurados (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const ahora = new Date().toISOString();
  const { data: vencidos } = await db.from("comunicados").select("id, programado_correo").lte("programado_para", ahora);
  if (!vencidos?.length) return Response.json({ comunicados: 0 });

  // Se reclaman antes de enviar (al quitar la fecha programada): si el cron corre dos veces, cada uno sale una sola vez.
  // Toma la fecha de hoy como fecha de publicación para que aparezca como nuevo.
  const publicados = [];
  for (const v of vencidos) {
    const { data } = await db
      .from("comunicados")
      .update({ programado_para: null, creado_en: ahora, ...(v.programado_correo ? { correo_enviado_en: ahora } : {}) })
      .eq("id", v.id)
      .not("programado_para", "is", null)
      .select("id, condominio_id, titulo, cuerpo, imagen_ruta, programado_correo");
    if (data?.[0]) publicados.push(data[0]);
  }

  const condominios = [...new Set(publicados.map((c) => c.condominio_id as string))];
  const { data: nombres } = condominios.length ? await db.from("condominios").select("id, nombre").in("id", condominios) : { data: [] };
  const nombreDe = new Map((nombres ?? []).map((n) => [n.id as string, n.nombre as string]));

  const resultado = [];
  for (const c of publicados) {
    const condo = { id: c.condominio_id as string, nombre: nombreDe.get(c.condominio_id as string) ?? "" };
    const correo = !!c.programado_correo;
    const x = await difundirComunicado(db, condo, { titulo: c.titulo as string, cuerpo: c.cuerpo as string | null, imagen_ruta: c.imagen_ruta as string | null }, { correo });
    // Sin ningún correo entregado se quita la marca de envío, para poder reenviarlo desde Comunicados.
    if (correo && x.correos === 0) await db.from("comunicados").update({ correo_enviado_en: null }).eq("id", c.id);
    await avisarAdministradores(
      db,
      condo.id,
      condo.nombre,
      "Comunicado programado enviado",
      [`Comunicado: ${c.titulo}`, `Notificaciones en la aplicación: ${x.notificaciones}`, ...(correo ? [`Correos enviados: ${x.correos}`] : []), ...(x.fallidos ? [`Correos fallidos: ${x.fallidos}`] : [])],
      "/admin/comunicados",
    );
    resultado.push({ id: c.id, ...x });
  }
  const push = await despacharPush().catch(() => 0);
  return Response.json({ comunicados: resultado.length, resultado, push });
}
