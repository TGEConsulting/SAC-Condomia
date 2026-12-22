import "server-only";
import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";

const CONSERVAR = 12;
/** Los mensajes del interfón solo los leen la caseta y la casa, y se borran a los 90 días: no se copian a los respaldos. */
const SIN_RESPALDO = ["interfon_mensajes"];
export const BUCKET_RESPALDOS = "respaldos";

export type ResultadoRespaldo = { archivo: string; tablas: number; filas: number; bytes: number; podados: number };

/**
 * Respaldo lógico de todas las tablas de la aplicación (JSON por tabla dentro de un .zip) guardado en el almacenamiento privado
 * `respaldos`. No incluye los archivos subidos (fotos, comprobantes, PDF) ni los usuarios de acceso (los administra Supabase Auth).
 * Conserva los últimos 12 respaldos.
 */
export async function generarRespaldo(db: SupabaseClient): Promise<ResultadoRespaldo> {
  const { data: tablas, error } = await db.rpc("tablas_respaldo");
  if (error || !Array.isArray(tablas)) throw new Error("No se pudo listar las tablas");
  const zip = new JSZip();
  const conteo: Record<string, number> = {};
  let filas = 0;
  const aRespaldar = (tablas as string[]).filter((t) => !SIN_RESPALDO.includes(t));
  for (const t of aRespaldar) {
    const { data, error: e } = await db.rpc("volcado_tabla", { p_tabla: t });
    if (e) throw new Error(`No se pudo respaldar la tabla ${t}`);
    const registros = (data ?? []) as unknown[];
    conteo[t] = registros.length;
    filas += registros.length;
    zip.file(`datos/${t}.json`, JSON.stringify(registros), { createFolders: false });
  }
  const ahora = new Date();
  const sello = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(ahora).replace(" ", "_").replace(":", "");
  zip.file("manifiesto.json", JSON.stringify({ generado: ahora.toISOString(), tablas: conteo, filas, nota: "Respaldo lógico de la base de datos (esquema public). No incluye archivos subidos ni usuarios de acceso." }, null, 2), { createFolders: false });
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const archivo = `respaldo-${sello}.zip`;
  const { error: errSubida } = await db.storage.from(BUCKET_RESPALDOS).upload(archivo, buf, { contentType: "application/zip", upsert: false });
  if (errSubida) throw new Error("No se pudo guardar el respaldo");

  // Conserva solo los últimos respaldos
  const { data: lista } = await db.storage.from(BUCKET_RESPALDOS).list("", { limit: 200, sortBy: { column: "name", order: "desc" } });
  const sobrantes = (lista ?? []).filter((f) => /^respaldo-.*\.zip$/.test(f.name)).slice(CONSERVAR).map((f) => f.name);
  if (sobrantes.length) await db.storage.from(BUCKET_RESPALDOS).remove(sobrantes);
  return { archivo, tablas: aRespaldar.length, filas, bytes: buf.length, podados: sobrantes.length };
}
