import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MESES } from "@/lib/finanzas";
import { medidasLogo, type Marca } from "@/lib/logo";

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

const MARINO = "132C4B";
const AZUL = "1D6FA5";
const GRIS = "3B4660";
const p = (texto: string, o: { negrita?: boolean; tam?: number; centro?: boolean; antes?: number; despues?: number; color?: string; junto?: boolean } = {}) =>
  `<w:p><w:pPr>${o.junto ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.antes ?? 0}" w:after="${o.despues ?? 80}"/>${o.centro ? '<w:jc w:val="center"/>' : ""}</w:pPr><w:r><w:rPr>${o.negrita ? "<w:b/>" : ""}<w:color w:val="${o.color ?? MARINO}"/><w:sz w:val="${(o.tam ?? 11) * 2}"/></w:rPr><w:t xml:space="preserve">${esc(texto)}</w:t></w:r></w:p>`;

const ANCHO = 13840; // ancho útil de la hoja carta horizontal, en veinteavos de punto
const sinBordes = '<w:tblBorders>' + ["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="nil"/>`).join("") + "</w:tblBorders>";
const EMU = 9525; // por píxel

/** Encabezado del documento: logo, condominio y título, cerrado con una franja azul marino. */
function encabezado(marca: Marca, titulo: string, nota: string) {
  const m = marca.logo ? medidasLogo(marca.logo, 170, 76) : null;
  const logo = m
    ? `<w:tc><w:tcPr><w:tcW w:w="2900" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:after="60"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${m.width * EMU}" cy="${m.height * EMU}"/><wp:docPr id="1" name="Logo" descr="Logo de ${esc(marca.nombre).replace(/"/g, "&quot;")}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${m.width * EMU}" cy="${m.height * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:tc>`
    : "";
  const texto = `<w:tc><w:tcPr><w:tcW w:w="${m ? ANCHO - 2900 : ANCHO}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${p(marca.nombre, { negrita: true, tam: 18, despues: 20 })}${p(titulo, { negrita: true, tam: 13, despues: 20, color: AZUL })}${p(nota, { tam: 10, despues: 60, color: GRIS })}</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${ANCHO}" w:type="dxa"/>${sinBordes.replace('<w:bottom w:val="nil"/>', `<w:bottom w:val="single" w:sz="24" w:color="${MARINO}"/>`)}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${m ? '<w:gridCol w:w="2900"/>' : ""}<w:gridCol w:w="${m ? ANCHO - 2900 : ANCHO}"/></w:tblGrid><w:tr>${logo}${texto}</w:tr></w:tbl>${p("", { tam: 4, despues: 60 })}`;
}

/** Tarjetas con los indicadores del mes, en un solo renglón. */
function tarjetas(datos: [string, string, string][]) {
  const w = Math.floor(ANCHO / datos.length);
  const celda = ([rotulo, valor, color]: [string, string, string]) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:tcBorders><w:left w:val="single" w:sz="36" w:color="${color}"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="EEF1F6"/></w:tcPr>${p(rotulo, { tam: 9, negrita: true, color: GRIS, antes: 60, despues: 0 })}${p(valor, { tam: 20, negrita: true, despues: 60 })}</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${w * datos.length}" w:type="dxa"/>${sinBordes}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="140" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${datos.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr>${datos.map(celda).join("")}</w:tr></w:tbl>`;
}

/** Gráfica de barras hecha con celdas: se ve igual en Word, en el celular y en Google Docs. */
function barras(datos: [string, number][], color: string) {
  const max = Math.max(1, ...datos.map(([, n]) => n));
  const etiqueta = 2600;
  const largo = 7800;
  const fin = ANCHO - etiqueta - largo;
  const celda = (w: number, contenido: string, fondo?: string, span = 1) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${contenido}</w:tc>`;
  // Cada renglón es su propia tabla: así el largo de una barra no obliga a las demás.
  return datos
    .map(([k, n]) => {
      const b = Math.max(120, Math.round((n / max) * largo));
      const g = [etiqueta, b, largo - b + fin];
      return `<w:tbl><w:tblPr><w:tblW w:w="${ANCHO}" w:type="dxa"/>${sinBordes}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${g.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:trHeight w:val="280" w:hRule="atLeast"/></w:trPr>${celda(g[0], p(k, { tam: 9, despues: 0 }))}${celda(g[1], p("", { tam: 6, despues: 0 }), color)}${celda(g[2], p(String(n), { tam: 9, negrita: true, despues: 0 }))}</w:tr></w:tbl>${p("", { tam: 2, despues: 0 })}`;
    })
    .join("");
}

function tabla(cabecera: string[], filas: string[][], anchos: number[]) {
  const borde = '<w:tblBorders>' + ["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:color="D9DEE7"/>`).join("") + "</w:tblBorders>";
  const celda = (t: string, ancho: number, cab: boolean, par: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${cab || par ? `<w:shd w:val="clear" w:color="auto" w:fill="${cab ? MARINO : "F6F8FB"}"/>` : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr><w:r><w:rPr>${cab ? "<w:b/>" : ""}<w:color w:val="${cab ? "FFFFFF" : MARINO}"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p></w:tc>`;
  const fila = (cs: string[], cab = false, par = false) => `<w:tr><w:trPr><w:cantSplit/>${cab ? "<w:tblHeader/>" : ""}</w:trPr>${cs.map((c, i) => celda(c, anchos[i], cab, par)).join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${borde}<w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${anchos.map((a) => `<w:gridCol w:w="${a}"/>`).join("")}</w:tblGrid>${fila(cabecera, true)}${filas.map((f, i) => fila(f, false, i % 2 === 1)).join("")}</w:tbl>`;
}

/** Genera el reporte mensual de incidencias de un origen como archivo Word (.docx). */
export async function reporteIncidenciasDocx(supabase: SupabaseClient, condominioId: string, marca: Marca, mes: string, origen: OrigenIncidencia): Promise<Buffer> {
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
    encabezado(marca, `${cfg.titulo} · ${etiquetaMes(mes)}`, `Generado el ${fecha(new Date().toISOString())}`),
    tarjetas([
      ["Levantadas en el mes", String(filas.length), MARINO],
      ["Resueltas o cerradas", String(resueltas.length), "8CC56F"],
      ["Siguen abiertas", String(abiertas), "F08A3C"],
      ["Abiertas de meses anteriores", String(pendientesPrevias), "A1260F"],
      ["Días para resolver (promedio)", promedio, AZUL],
    ]),
    ...(filas.length
      ? [
          p("Por categoría", { negrita: true, tam: 12, antes: 220, junto: true }),
          barras(cuenta("categoria").map(([k, v]): [string, number] => [k, v]).slice(0, 8), AZUL),
          p("Por prioridad", { negrita: true, tam: 12, antes: 160, junto: true }),
          barras(cuenta("prioridad").map(([k, v]): [string, number] => [k.charAt(0).toUpperCase() + k.slice(1), v]), "F08A3C"),
        ]
      : []),
    p("Detalle", { negrita: true, tam: 12, antes: 240, junto: true }),
    filas.length
      ? tabla(
          ["#", "Fecha", "Categoría", "Ubicación / unidad", "Prioridad", "Estado", "Resolución", "Proveedor", "Descripción"],
          filas.map((f) => [
            String(f.numero ?? ""),
            fecha(f.creado_en),
            f.categoria,
            [f.ubicacion, f.unidad ? `Unidad ${f.unidad}` : null].filter(Boolean).join(" · ") || "—",
            f.prioridad.charAt(0).toUpperCase() + f.prioridad.slice(1),
            ESTADO[f.estado] ?? f.estado,
            f.resuelta_en && cerrada(f.estado) ? `${fecha(f.resuelta_en)} (${Math.round((Date.parse(f.resuelta_en) - Date.parse(f.creado_en)) / 86400000)} d)` : "—",
            f.proveedor_id ? (nombre.get(f.proveedor_id) ?? "Asignado") : "—",
            (f.descripcion ?? "").slice(0, 160),
          ]),
          [600, 1100, 1300, 1840, 1000, 1100, 1500, 1500, 3900],
        )
      : p("No se levantaron incidencias en este mes."),
  ].join("");

  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PAQ = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  const TIPO = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  const campo = (c: string) => `<w:r><w:rPr><w:color w:val="${GRIS}"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="${GRIS}"/><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> ${c} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const txt = (t: string) => `<w:r><w:rPr><w:color w:val="${GRIS}"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const zip = new JSZip();
  const o = { createFolders: false };
  zip.file("[Content_Types].xml", `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${TIPO}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TIPO}.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="${TIPO}.footer+xml"/></Types>`, o);
  zip.file("_rels/.rels", `${X}<Relationships ${PAQ}><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`, o);
  zip.file("word/_rels/document.xml.rels", `${X}<Relationships ${PAQ}><Relationship Id="rIdEst" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rIdPie" Type="${REL}/footer" Target="footer1.xml"/>${marca.logo ? `<Relationship Id="rIdLogo" Type="${REL}/image" Target="media/logo.${marca.logo.ext}"/>` : ""}</Relationships>`, o);
  zip.file("word/styles.xml", `${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-MX"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`, o);
  zip.file("word/footer1.xml", `${X}<w:ftr ${W}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${ANCHO}"/></w:tabs></w:pPr>${txt(`${marca.nombre} · Documento confidencial del condominio · Generado por Condomia`)}<w:r><w:tab/></w:r>${txt("Página ")}${campo("PAGE")}${txt(" de ")}${campo("NUMPAGES")}</w:p></w:ftr>`, o);
  if (marca.logo) zip.file(`word/media/logo.${marca.logo.ext}`, marca.logo.datos, o);
  zip.file("word/document.xml", `${X}<w:document ${W} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${cuerpo}<w:sectPr><w:footerReference w:type="default" r:id="rIdPie"/><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="800" w:right="1000" w:bottom="900" w:left="1000" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`, o);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export const nombreArchivoIncidencias = (origen: OrigenIncidencia, mes: string) => `${REPORTES_INCIDENCIAS.find((r) => r.origen === origen)!.archivo} ${mes.slice(0, 7)}.docx`;
