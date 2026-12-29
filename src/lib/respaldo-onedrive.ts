import "server-only";
import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { limpiarNombre, subirArchivo, tokenAcceso } from "@/lib/onedrive";

/*
 * Respaldo en OneDrive, en carpetas por condominio y módulo:
 *   Condomia - Respaldo/<Condominio>/<Módulo>/<Módulo>.xlsx   (una hoja por tabla; se reemplaza cada semana,
 *                                                              OneDrive guarda las versiones anteriores)
 *   Condomia - Respaldo/<Condominio>/<Módulo>/<subcarpeta>/…  (fotos, comprobantes y PDF; solo los nuevos)
 * No se copian las fotos de identificaciones ni de placas de las visitas (datos personales).
 */

export const CARPETA_RAIZ = "Condomia - Respaldo";
const DIAS_ENTRE_EXCEL = 6;

const MODULOS: Record<string, string[]> = {
  "Pagos y cobranza": ["cuotas", "pagos", "abonos", "avisos_pago", "saldos_favor", "pagos_anuales", "devoluciones", "cobranza_recordatorios", "envios_estado_cuenta", "morosidad_historica"],
  Finanzas: ["gastos", "gastos_desglose", "gasto_partidas", "gastos_programados", "categorias_gasto", "ingresos_varios", "cuentas", "movimientos_banco", "traspasos", "fondos_config", "fondos_traspasos", "presupuestos", "periodos_cerrados", "estados_bancarios", "proveedores_fiscales", "activos"],
  Comunicados: ["comunicados", "avisos_condominio", "firmas_aviso", "asambleas", "encuestas", "cuestionarios", "cuestionario_respuestas"],
  Documentos: ["documentos"],
  "Visitas y accesos": ["visitas", "paquetes", "bitacora_accesos", "proveedores_autorizados", "tags_acceso", "interfon_llamadas", "interfon_devoluciones", "alertas_sos"],
  "Incidencias y rondas": ["incidencias", "incidencia_comentarios", "rondas", "ordenes_trabajo", "mantenimientos_programados", "servicios_programados", "proyectos", "tickets"],
  Reservaciones: ["areas_reservables", "reservaciones"],
  "Unidades y residentes": ["unidades", "contactos_unidad", "inscripciones"],
  "Mercado vecinal": ["mercado_anuncios"],
};

/** Subcarpeta de evidencias → módulo y carpeta en OneDrive. */
const EVIDENCIAS: Record<string, string[]> = {
  avisos: ["Pagos y cobranza", "Comprobantes de pago"],
  gastos: ["Finanzas", "Comprobantes de gastos"],
  rondas: ["Incidencias y rondas", "Fotos de rondas"],
  incidencias: ["Incidencias y rondas", "Fotos de incidencias"],
  firmas: ["Comunicados", "Firmas"],
  convenios: ["Pagos y cobranza", "Convenios firmados"],
};

export type ResultadoOneDrive = { cuenta?: string; excel: number; archivos: number; pendientes: boolean; errores: string[]; fecha: string };

type Condo = { id: string; carpeta: string };

async function condominios(db: SupabaseClient): Promise<Condo[]> {
  const { data } = await db.from("condominios").select("id, nombre").order("creado_en");
  const lista = (data ?? []) as { id: string; nombre: string }[];
  const repetidos = new Set(lista.map((c) => c.nombre).filter((n, i, a) => a.indexOf(n) !== i));
  return lista.map((c) => ({ id: c.id, carpeta: limpiarNombre(repetidos.has(c.nombre) ? `${c.nombre} (${c.id.slice(0, 4)})` : c.nombre) }));
}

async function filasDe(db: SupabaseClient, tabla: string, condominioId: string): Promise<Record<string, unknown>[] | null> {
  const filas: Record<string, unknown>[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db.from(tabla).select("*").eq("condominio_id", condominioId).range(desde, desde + 999);
    if (error) return desde === 0 ? null : filas; // tabla que ya no existe o sin condominio_id: se omite
    filas.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < 1000) return filas;
  }
}

/** Agrega nombre y correo a las inscripciones para que el directorio se entienda sin cruzar tablas. */
async function conPerfiles(db: SupabaseClient, filas: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  const ids = [...new Set(filas.map((f) => f.user_id).filter(Boolean))] as string[];
  const perfiles = new Map<string, { nombre?: string; correo?: string }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("perfiles").select("id, nombre, correo").in("id", ids.slice(i, i + 200));
    for (const p of data ?? []) perfiles.set(p.id as string, p as { nombre?: string; correo?: string });
  }
  return filas.map((f) => ({ nombre: perfiles.get(f.user_id as string)?.nombre ?? "", correo: perfiles.get(f.user_id as string)?.correo ?? "", ...f }));
}

const celda = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : (v as string | number | boolean));

async function libroModulo(db: SupabaseClient, condominioId: string, tablas: string[]): Promise<Buffer | null> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  wb.created = new Date();
  let hojas = 0;
  for (const tabla of tablas) {
    let filas = await filasDe(db, tabla, condominioId);
    if (filas === null) continue;
    if (tabla === "inscripciones") filas = await conPerfiles(db, filas);
    const ws = wb.addWorksheet(tabla.slice(0, 31));
    hojas++;
    const columnas = filas.length ? Object.keys(filas[0]) : ["(sin registros)"];
    ws.columns = columnas.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
    const enc = ws.getRow(1);
    enc.font = { bold: true, color: { argb: "FFFFFFFF" } };
    enc.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF132C4B" } }));
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const f of filas) ws.addRow(Object.fromEntries(columnas.map((c) => [c, celda(f[c])])));
  }
  return hojas ? Buffer.from(await wb.xlsx.writeBuffer()) : null;
}

/** Ruta en OneDrive de un archivo del almacenamiento, o null si no se copia. */
function destino(bucket: string, nombre: string, carpetas: Map<string, string>, titulos: Map<string, string>): string[] | null {
  const [condo, ...resto] = nombre.split("/");
  const carpeta = carpetas.get(condo);
  if (!carpeta || !resto.length) return null;
  const base = [CARPETA_RAIZ, carpeta];
  const archivo = resto.at(-1)!;
  switch (bucket) {
    case "comunicados":
      return [...base, "Comunicados", "Imágenes", archivo];
    case "documentos": {
      const titulo = titulos.get(nombre);
      const ext = archivo.includes(".") ? archivo.slice(archivo.lastIndexOf(".")) : "";
      return [...base, "Documentos", "Archivos", titulo ? `${limpiarNombre(titulo).slice(0, 80)} (${archivo.slice(0, 8)})${ext}` : archivo];
    }
    case "estados_bancarios":
      return [...base, "Finanzas", "Estados bancarios", archivo];
    case "logos":
      return [...base, "Condominio", archivo];
    case "evidencias": {
      const sub = resto[0];
      if (sub === "identificaciones" || sub === "placas") return null;
      const [modulo, subcarpeta] = EVIDENCIAS[sub] ?? ["Otros archivos", limpiarNombre(sub)];
      return [...base, modulo, subcarpeta, ...resto.slice(1, -1).map(limpiarNombre), archivo];
    }
  }
  return null;
}

/**
 * Corre una tanda del respaldo: los Excel si toca (cada semana) y luego los archivos nuevos hasta agotar el tiempo.
 * Lo que falte se sube en la siguiente corrida.
 */
export async function respaldarEnOneDrive(db: SupabaseClient, limiteMs = 240_000, forzarExcel = false): Promise<ResultadoOneDrive | null> {
  const inicio = Date.now();
  const { data: con } = await db.from("onedrive_conexion").select("cuenta, ultimo_excel").eq("id", 1).maybeSingle();
  if (!con) return null;
  const res: ResultadoOneDrive = { cuenta: con.cuenta ?? undefined, excel: 0, archivos: 0, pendientes: false, errores: [], fecha: new Date().toISOString() };
  const guardar = async () => {
    await db.from("onedrive_conexion").update({ ultimo_intento: res.fecha, ultimo_resultado: { ...res, errores: res.errores.slice(0, 10) } }).eq("id", 1);
    return res;
  };

  let token: string | null;
  try {
    token = await tokenAcceso(db);
  } catch (e) {
    res.errores.push(e instanceof Error ? e.message : "No se pudo entrar a OneDrive");
    return guardar();
  }
  if (!token) {
    res.errores.push("La conexión con OneDrive ya no es válida: vuelve a conectarla.");
    return guardar();
  }

  const condos = await condominios(db);
  const tocaExcel = forzarExcel || !con.ultimo_excel || Date.now() - new Date(con.ultimo_excel).getTime() > DIAS_ENTRE_EXCEL * 86_400_000;
  if (tocaExcel) {
    for (const c of condos) {
      for (const [modulo, tablas] of Object.entries(MODULOS)) {
        try {
          const libro = await libroModulo(db, c.id, tablas);
          if (libro) {
            await subirArchivo(token, [CARPETA_RAIZ, c.carpeta, modulo, `${modulo}.xlsx`], libro, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            res.excel++;
          }
        } catch (e) {
          res.errores.push(`${c.carpeta} · ${modulo}: ${e instanceof Error ? e.message : "error"}`);
        }
      }
    }
    if (!res.errores.length) await db.from("onedrive_conexion").update({ ultimo_excel: res.fecha }).eq("id", 1);
  }

  const carpetas = new Map(condos.map((c) => [c.id, c.carpeta]));
  const { data: docs } = await db.from("documentos").select("ruta, titulo");
  const titulos = new Map(((docs ?? []) as { ruta: string; titulo: string }[]).map((d) => [d.ruta, d.titulo]));
  let fallidos = 0;
  while (Date.now() - inicio < limiteMs) {
    const { data: pendientes, error } = await db.rpc("onedrive_pendientes", { p_limite: 40 });
    if (error) {
      res.errores.push("No se pudo consultar los archivos pendientes");
      break;
    }
    const lista = (pendientes ?? []) as { bucket_id: string; nombre: string }[];
    if (!lista.length) break;
    let avance = 0;
    for (const p of lista) {
      if (Date.now() - inicio >= limiteMs) break;
      const ruta = destino(p.bucket_id, p.nombre, carpetas, titulos);
      try {
        if (ruta) {
          const { data: blob, error: e } = await db.storage.from(p.bucket_id).download(p.nombre);
          if (e || !blob) throw new Error(`No se pudo leer ${p.nombre}`);
          await subirArchivo(token, ruta, Buffer.from(await blob.arrayBuffer()), blob.type || undefined);
          res.archivos++;
        }
        // Copiado (o que no se copia): se marca para no volver a intentarlo.
        await db.from("onedrive_archivos").upsert({ bucket_id: p.bucket_id, nombre: p.nombre }, { onConflict: "bucket_id,nombre" });
        avance++;
      } catch (e) {
        fallidos++;
        res.errores.push(e instanceof Error ? e.message : "error al subir");
      }
    }
    if (!avance || fallidos > 20) break; // sin avance: se reintenta en la siguiente corrida
  }
  const { data: quedan } = await db.rpc("onedrive_pendientes", { p_limite: 1 });
  res.pendientes = !!(quedan as unknown[] | null)?.length;
  return guardar();
}
