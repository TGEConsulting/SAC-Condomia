import { timingSafeEqual } from "node:crypto";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { avisarAdministradores } from "@/lib/aviso-admin";
import { difundirAvisoServicio } from "@/lib/aviso-servicio";

/**
 * Recordatorio automático del calendario de servicios. Vercel Cron la invoca a diario (ver vercel.json)
 * con `Authorization: Bearer $CRON_SECRET`: avisa a los residentes de los servicios de MAÑANA (hora de México),
 * por los medios que eligió la administración en cada uno (aplicación y/o correo).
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
    return Response.json({ error: "Recordatorios no configurados (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const manana = new Date(Date.parse(`${hoyISO()}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

  // Se reclaman antes de avisar: si el cron corre dos veces, cada servicio avisa una sola vez.
  const { data: servicios, error } = await db
    .from("servicios_programados")
    .update({ aviso_previo_enviado_en: new Date().toISOString() })
    .eq("fecha", manana)
    .eq("estado", "programado")
    .eq("avisar_residentes", true)
    .is("aviso_previo_enviado_en", null)
    .select("condominio_id, titulo, hora_inicio, lugar, aviso_app, aviso_correo, aviso_mensaje");
  if (error) return Response.json({ error: "No se pudieron leer los servicios." }, { status: 500 });
  // Sin servicios también se entregan los avisos que creó la base en la mañana (preguntas a residentes, recordatorios).
  if (!servicios?.length) return Response.json({ servicios: 0, notificaciones: 0, correos: 0, push: await despacharPush().catch(() => 0) });

  const condominios = [...new Set(servicios.map((s) => s.condominio_id as string))];
  const { data: nombres } = await db.from("condominios").select("id, nombre").in("id", condominios);
  let notificaciones = 0;
  let correos = 0;
  for (const cid of condominios) {
    const condo = { id: cid, nombre: nombres?.find((n) => n.id === cid)?.nombre ?? "Condominio" };
    const delCondo = servicios.filter((s) => s.condominio_id === cid);
    let enviadas = 0;
    let porCorreo = 0;
    for (const s of delCondo) {
      const cuando = ["Mañana", s.hora_inicio ? (s.hora_inicio as string).slice(0, 5) : null, s.lugar].filter(Boolean).join(" · ");
      const r = await difundirAvisoServicio(db, condo, { titulo: `Mañana: ${s.titulo}`, cuando, mensaje: (s.aviso_mensaje as string | null) ?? null }, { app: s.aviso_app !== false, correo: !!s.aviso_correo });
      enviadas += r.notificaciones;
      porCorreo += r.correos;
    }
    notificaciones += enviadas;
    correos += porCorreo;
    // Resumen a la administración de cada condominio
    await avisarAdministradores(db, cid, condo.nombre, "Recordatorio de servicios enviado", [
      `Servicios de mañana: ${delCondo.map((s) => s.titulo).join(", ")}`,
      `Notificaciones a residentes: ${enviadas}`,
      ...(porCorreo ? [`Correos enviados: ${porCorreo}`] : []),
    ], "/admin/servicios");
  }
  const push = await despacharPush().catch(() => 0);
  return Response.json({ servicios: servicios.length, notificaciones, correos, push });
}
