import { timingSafeEqual } from "node:crypto";
import { olvidarCelulares } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Retención de datos. Vercel Cron la invoca a diario (ver vercel.json) con
 * `Authorization: Bearer $CRON_SECRET`. Solo actúa sobre las políticas ACTIVAS de la tabla
 * `politica_retencion`; si no hay ninguna activa, no borra nada. Aparte, siempre termina de borrar en Firebase los celulares de quien
 * cerró su sesión o eliminó su cuenta.
 */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "Retención no configurada (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const resultado: { fotosEliminadas: number; referenciasLimpiadas: number; filas: Record<string, number>; celulares: number; errores: string[] } = {
    fotosEliminadas: 0,
    referenciasLimpiadas: 0,
    filas: {},
    celulares: 0,
    errores: [],
  };

  // 1) Fotos: primero se borra el archivo y solo después se quita la referencia
  const { data: vencidas, error: errFotos } = await db.rpc("retencion_fotos_vencidas");
  if (errFotos) resultado.errores.push(`fotos: ${errFotos.message}`);
  const rutas = ((vencidas ?? []) as { ruta: string }[]).map((r) => r.ruta);
  for (let i = 0; i < rutas.length; i += 100) {
    const lote = rutas.slice(i, i + 100);
    const { error } = await db.storage.from("evidencias").remove(lote);
    if (error) {
      resultado.errores.push(`almacenamiento: ${error.message}`);
      continue; // si no se pudo borrar el archivo, la referencia se conserva
    }
    resultado.fotosEliminadas += lote.length;
    const { data: n, error: errMarca } = await db.rpc("retencion_fotos_marcar", { p_rutas: lote });
    if (errMarca) resultado.errores.push(`referencias: ${errMarca.message}`);
    else resultado.referenciasLimpiadas += Number(n ?? 0);
  }

  // 2) Registros vencidos de las demás políticas activas
  const { data: filas, error: errFilas } = await db.rpc("retencion_aplicar_filas");
  if (errFilas) resultado.errores.push(`filas: ${errFilas.message}`);
  for (const f of (filas ?? []) as { clave: string; borrados: number }[]) resultado.filas[f.clave] = f.borrados;

  // 3) Audios del interfón cuyo mensaje ya se borró, o que se grabaron y nunca se enviaron
  const { data: huerfanos, error: errAudios } = await db.rpc("interfon_audios_huerfanos");
  if (errAudios) resultado.errores.push(`audios: ${errAudios.message}`);
  const audios = (huerfanos ?? []) as string[];
  for (let i = 0; i < audios.length; i += 100) {
    const { error } = await db.storage.from("interfon_audios").remove(audios.slice(i, i + 100));
    if (error) resultado.errores.push(`audios: ${error.message}`);
    else resultado.filas.interfon_audios = (resultado.filas.interfon_audios ?? 0) + Math.min(100, audios.length - i);
  }

  // 4) Identificadores de la app para celular que hay que borrar en Firebase
  try {
    const { borrados, pendientes } = await olvidarCelulares();
    resultado.celulares = borrados;
    if (pendientes) resultado.errores.push(`celulares: ${pendientes} por borrar en Firebase`);
  } catch (e) {
    resultado.errores.push(`celulares: ${e instanceof Error ? e.message : "error"}`);
  }

  return Response.json(resultado, { status: resultado.errores.length ? 207 : 200 });
}
