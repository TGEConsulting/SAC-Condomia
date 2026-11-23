import { timingSafeEqual } from "node:crypto";
import { asignarTagHikvision, cambiarEstadoUsuarioHikvision, HikvisionError } from "@/lib/hikvision";
import { adminClient } from "@/lib/supabase/admin";
import { puertasDeTipo, type TagAcceso } from "@/lib/tags-auth";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Sincroniza los tags con el controlador Hikvision. Vercel Cron la invoca a diario (ver vercel.json) con
 * `Authorization: Bearer $CRON_SECRET`: 1) reevalúa la morosidad (que cambia con el paso del tiempo) y
 * 2) reenvía al controlador los tags con `sincronizado_hikvision = false`.
 */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_POR_CORRIDA = 40;

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "Sincronización no configurada (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  // 1) Morosidad: suspende/reactiva en la base los tags de cada condominio.
  const { data: condos } = await db.from("tags_acceso").select("condominio_id").neq("estado", "inactivo");
  for (const id of new Set((condos ?? []).map((c) => c.condominio_id as string))) {
    await db.rpc("fn_sincronizar_tags_condominio", { p_condominio: id });
  }

  // 2) Reenvío al controlador de lo pendiente.
  const { data: pendientes } = await db.from("tags_acceso").select("*").eq("sincronizado_hikvision", false).neq("estado", "inactivo").order("actualizado_en").limit(MAX_POR_CORRIDA);
  let sincronizados = 0;
  let fallidos = 0;
  let detenido: string | null = null;
  for (const t of (pendientes ?? []) as TagAcceso[]) {
    try {
      try {
        await cambiarEstadoUsuarioHikvision(t.employee_no, t.estado === "activo");
      } catch (e) {
        if (e instanceof HikvisionError && e.message.startsWith("No se pudo conectar")) throw e;
        // El usuario aún no existe en el controlador (alta que falló): se registra completo.
        await asignarTagHikvision({ employeeNo: t.employee_no, nombre: t.nombre_residente, cardNo: t.card_no, habilitado: t.estado === "activo", puertas: puertasDeTipo(t.tipo) });
      }
      await db.from("tags_acceso").update({ sincronizado_hikvision: true, error_sincronizacion: null }).eq("id", t.id);
      sincronizados++;
    } catch (e) {
      const msg = e instanceof HikvisionError ? e.message : "Error inesperado al sincronizar.";
      await db.from("tags_acceso").update({ error_sincronizacion: msg }).eq("id", t.id);
      fallidos++;
      // Sin conexión con el controlador: no tiene caso intentar con el resto.
      if (msg.startsWith("No se pudo conectar")) {
        detenido = msg;
        break;
      }
    }
  }
  return Response.json({ pendientes: pendientes?.length ?? 0, sincronizados, fallidos, detenido });
}
