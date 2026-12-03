import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MESES } from "@/lib/finanzas";

export type OrigenIncidencia = "residente" | "administracion" | "comite" | "vigilancia";
export const REPORTES_INCIDENCIAS: { origen: OrigenIncidencia; titulo: string; archivo: string }[] = [
  { origen: "residente", titulo: "Incidencias de residentes", archivo: "Incidencias de residentes" },
  { origen: "administracion", titulo: "Incidencias de la administración", archivo: "Incidencias de administración" },
  { origen: "comite", titulo: "Incidencias del comité", archivo: "Incidencias del comité" },
  { origen: "vigilancia", titulo: "Incidencias de vigilancia", archivo: "Incidencias de vigilancia" },
];

type Fila = { numero: number | null; creado_en: string; categoria: string; ubicacion: string | null; unidad: string | null; descripcion: string | null; prioridad: string; estado: string; resuelta_en: string | null; proveedor_id: string | null; reportada_por: string };
const ESTADO: Record<string, string> = { nueva: "Nueva", asignada: "Asignada", en_proceso: "En proceso", resuelta: "Resuelta", cerrada: "Cerrada" };
const cerrada = (e: string) => e === "resuelta" || e === "cerrada";
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const fecha = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

/** Mes anterior (AAAA-MM-01) según la hora de México. */
export function mesAnteriorMx(): string {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const d = new Date(`${hoy.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.toISOString().slice(0, 7)}-01`;
}

export const etiquetaMes = (mes: string) => {
  const d = new Date(`${mes}T12:00:00`);
  return `${MESES[d.getMonth()]} ${d.getFullYear()}`;
};

async function cargar(supabase: SupabaseClient, condominioId: string, mes: string, origen: OrigenIncidencia) {
  const d = new Date(`${mes}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const siguiente = `${d.toISOString().slice(0, 7)}-01`;
  const campos = "numero, creado_en, categoria, ubicacion, unidad, descripcion, prioridad, estado, resuelta_en, proveedor_id, reportada_por";
  const [{ data: delMes }, { data: previas }] = await Promise.all([
    supabase.from("incidencias").select(campos).eq("condominio_id", condominioId).eq("origen", origen).gte("creado_en", `${mes}T00:00:00-06:00`).lt("creado_en", `${siguiente}T00:00:00-06:00`).order("creado_en"),
    supabase.from("incidencias").select("id").eq("condominio_id", condominioId).eq("origen", origen).lt("creado_en", `${mes}T00:00:00-06:00`).not("estado", "in", "(resuelta,cerrada)"),
  ]);
  return { filas: (delMes ?? []) as Fila[], pendientesPrevias: previas?.length ?? 0 };
}

const p = (texto: string, o: { negrita?: boolean; tam?: number; centro?: boolean; antes?: number } = {}) =>
  `<w:p><w:pPr>${o.centro ? '<w:jc w:val="center"/>' : ""}<w:spacing w:before="${o.antes ?? 0}" w:after="80"/></w:pPr><w:r><w:rPr>${o.negrita ? "<w:b/>" : ""}<w:sz w:val="${(o.tam ?? 11) * 2}"/></w:rPr><w:t xml:space="preserve">${esc(texto)}</w:t></w:r></w:p>`;

function tabla(cabecera: string[], filas: string[][], anchos: number[]) {
  const borde = '<w:tblBorders>' + ["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:color="9AA5B5"/>`).join("") + "</w:tblBorders>";
  const celda = (t: string, ancho: number, cab = false) =>
    `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${cab ? '<w:shd w:val="clear" w:color="auto" w:fill="132C4B"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr>${cab ? '<w:b/><w:color w:val="FFFFFF"/>' : ""}<w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p></w:tc>`;
  const fila = (cs: string[], cab = false) => `<w:tr>${cab ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cs.map((c, i) => celda(c, anchos[i], cab)).join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${borde}<w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>${fila(cabecera, true)}${filas.map((f) => fila(f)).join("")}</w:tbl>`;
}

/** Genera el reporte mensual de incidencias de un origen como archivo Word (.docx). */
export async function reporteIncidenciasDocx(supabase: SupabaseClient, condominioId: string, condominio: string, mes: string, origen: OrigenIncidencia): Promise<Buffer> {
  const cfg = REPORTES_INCIDENCIAS.find((r) => r.origen === origen)!;
  const { filas, pendientesPrevias } = await cargar(supabase, condominioId, mes, origen);
  const ids = [...new Set(filas.map((f) => f.proveedor_id).filter(Boolean))] as string[];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] as { id: string; nombre: string }[] };
  const nombre = new Map((perfiles ?? []).map((x) => [x.id, x.nombre]));

  const resueltas = filas.filter((f) => cerrada(f.estado));
  const abiertas = filas.length - resueltas.length;
  const dias = resueltas.filter((f) => f.resuelta_en).map((f) => (Date.parse(f.resuelta_en!) - Date.parse(f.creado_en)) / 86400000);
  const promedio = dias.length ? (dias.reduce((a, b) => a + b, 0) / dias.length).toFixed(1) : "—";
  const cuenta = (campo: "prioridad" | "categoria") => {
    const m = new Map<string, number>();
    for (const f of filas) m.set(f[campo], (m.get(f[campo]) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  const cuerpo = [
    p(condominio, { negrita: true, tam: 18, antes: 0 }),
    p(`${cfg.titulo} · ${etiquetaMes(mes)}`, { negrita: true, tam: 14 }),
    p("Resumen", { negrita: true, tam: 12, antes: 160 }),
    tabla(
      ["Concepto", "Cantidad"],
      [
        ["Incidencias levantadas en el mes", String(filas.length)],
        ["Resueltas o cerradas", String(resueltas.length)],
        ["Siguen abiertas", String(abiertas)],
        ["Abiertas de meses anteriores", String(pendientesPrevias)],
        ["Tiempo promedio de resolución (días)", promedio],
        ["Por prioridad", cuenta("prioridad").map(([k, v]) => `${k}: ${v}`).join(" · ") || "—"],
        ["Por categoría", cuenta("categoria").map(([k, v]) => `${k}: ${v}`).join(" · ") || "—"],
      ],
      [5200, 8200],
    ),
    p("Detalle", { negrita: true, tam: 12, antes: 200 }),
    filas.length
      ? tabla(
          ["#", "Fecha", "Categoría", "Ubicación / unidad", "Prioridad", "Estado", "Resolución", "Proveedor", "Descripción"],
          filas.map((f) => [
            String(f.numero ?? ""),
            fecha(f.creado_en),
            f.categoria,
            [f.ubicacion, f.unidad ? `Unidad ${f.unidad}` : null].filter(Boolean).join(" · ") || "—",
            f.prioridad,
            ESTADO[f.estado] ?? f.estado,
            f.resuelta_en && cerrada(f.estado) ? `${fecha(f.resuelta_en)} (${Math.round((Date.parse(f.resuelta_en) - Date.parse(f.creado_en)) / 86400000)} d)` : "—",
            f.proveedor_id ? (nombre.get(f.proveedor_id) ?? "Asignado") : "—",
            (f.descripcion ?? "").slice(0, 160),
          ]),
          [500, 1000, 1300, 1700, 900, 1100, 1500, 1500, 3900],
        )
      : p("No se levantaron incidencias en este mes."),
    p(`Generado automáticamente por SAC Condomia el ${fecha(new Date().toISOString())}. Documento confidencial del condominio.`, { tam: 8, antes: 240 }),
  ].join("");

  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', { createFolders: false });
  zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>', { createFolders: false });
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`, { createFolders: false });
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export const nombreArchivoIncidencias = (origen: OrigenIncidencia, mes: string) => `${REPORTES_INCIDENCIAS.find((r) => r.origen === origen)!.archivo} ${mes.slice(0, 7)}.docx`;
