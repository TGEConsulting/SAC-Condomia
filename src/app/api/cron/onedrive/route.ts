import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { respaldarEnOneDrive } from "@/lib/respaldo-onedrive";
import { oneDriveConfigurado } from "@/lib/onedrive";

export const maxDuration = 300;

/** Respaldo diario en OneDrive (Excel cada semana, archivos nuevos cada día). Vercel Cron lo invoca con `Authorization: Bearer $CRON_SECRET`. */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || !oneDriveConfigurado()) return Response.json({ error: "No configurado" }, { status: 503 });
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });
  const r = await respaldarEnOneDrive(adminClient(), 240_000);
  return Response.json(r ?? { omitido: "OneDrive no está conectado" });
}
