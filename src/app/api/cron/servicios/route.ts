import { timingSafeEqual } from "node:crypto";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Recordatorio automático del calendario de servicios. Vercel Cron la invoca a diario (ver vercel.json)
 * con `Authorization: Bearer $CRON_SECRET`: avisa a los residentes de los servicios de MAÑANA (hora de México).
 */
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
    .select("condominio_id, titulo, hora_inicio, lugar");
  if (error) return Response.json({ error: "No se pudieron leer los servicios." }, { status: 500 });
  // Sin servicios también se entregan los avisos que creó la base en la mañana (preguntas a residentes, recordatorios).
  if (!servicios?.length) return Response.json({ servicios: 0, notificaciones: 0, push: await despacharPush().catch(() => 0) });

  const condominios = [...new Set(servicios.map((s) => s.condominio_id as string))];
  const { data: insc } = await db.from("inscripciones").select("user_id, condominio_id").in("condominio_id", condominios).eq("rol", "residente").eq("estado", "activo");
  const residentes = new Map<string, Set<string>>();
  for (const i of insc ?? []) residentes.set(i.condominio_id, (residentes.get(i.condominio_id) ?? new Set()).add(i.user_id));

  const filas = servicios.flatMap((s) => {
    const cuerpo = ["Mañana", s.hora_inicio ? (s.hora_inicio as string).slice(0, 5) : null, s.lugar].filter(Boolean).join(" · ");
    return [...(residentes.get(s.condominio_id) ?? [])].map((user_id) => ({
      user_id,
      condominio_id: s.condominio_id,
      titulo: `Mañana: ${s.titulo}`,
      cuerpo,
      url: "/residente/servicios",
    }));
  });
  for (let i = 0; i < filas.length; i += 500) {
    const { error: errIns } = await db.from("notificaciones").insert(filas.slice(i, i + 500));
    if (errIns) return Response.json({ error: "No se pudieron crear las notificaciones." }, { status: 500 });
  }
  // Resumen a la administración de cada condominio
  const { data: nombres } = await db.from("condominios").select("id, nombre").in("id", condominios);
  for (const cid of condominios) {
    const delCondo = servicios.filter((s) => s.condominio_id === cid);
    const enviadas = filas.filter((f) => f.condominio_id === cid).length;
    await avisarAdministradores(db, cid, nombres?.find((n) => n.id === cid)?.nombre ?? "Condominio", "Recordatorio de servicios enviado", [
      `Servicios de mañana: ${delCondo.map((s) => s.titulo).join(", ")}`,
      `Notificaciones a residentes: ${enviadas}`,
    ], "/admin/servicios");
  }
  const push = await despacharPush().catch(() => 0);
  return Response.json({ servicios: servicios.length, notificaciones: filas.length, push });
}
