import JSZip from "jszip";
import type { Workbook } from "exceljs";

/**
 * Gráficas nativas de Excel (barras, columnas, apiladas, líneas, pastel y dona) que se inyectan en un libro ya generado
 * con ExcelJS, que no las soporta. Cada gráfica lee sus datos de un rango de celdas, así que se pueden editar en Excel.
 */
export type Serie = { nombre: string; ref: string; color: string };
export type Grafica = {
  hoja: string;
  tipo: "barras" | "columnas" | "apiladas" | "lineas" | "pastel" | "dona";
  titulo: string;
  /** Rango de categorías, por ejemplo 'Datos'!$A$3:$A$9 */
  cat: string;
  series: Serie[];
  /** [columna inicial, fila inicial, columna final, fila final], base 0 (como las cuadrículas de Excel). */
  ancla: [number, number, number, number];
  maximo?: number;
  porcentaje?: boolean;
  /** Colores por punto (pastel y dona). */
  colores?: string[];
  /** Formato de las cifras del eje y de las etiquetas, por ejemplo "$"#,##0. Si falta: porcentaje o general. */
  formato?: string;
  /** Formato solo del eje, si conviene más corto que el de las etiquetas (por ejemplo, en miles). */
  formatoEje?: string;
  /** Mostrar la cifra de cada barra o punto. Si falta: sí, menos en las apiladas. */
  etiquetas?: boolean;
};

export const PALETA = ["1D6FA5", "8CC56F", "FF8A1F", "FFD23F", "132C4B", "7B61C9", "E4572E", "2BB5A5"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const relacion = (tipo: string) => `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tipo}`;
const relleno = (c: string) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;

function titulo(t: string) {
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1100" b="1"/></a:pPr><a:r><a:rPr lang="es-MX" sz="1100" b="1">${relleno("132C4B")}</a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:layout><c:manualLayout><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="0.015"/><c:y val="0.02"/></c:manualLayout></c:layout><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`;
}

/** Copia de los valores de un rango dentro de la gráfica: sin ella, las vistas previas (correo, celular, Drive) la muestran vacía. */
function copia(libro: Workbook | undefined, ref: string, texto: boolean): string {
  const m = /^'?(.+?)'?!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)$/.exec(ref);
  const hoja = m && libro?.getWorksheet(m[1]);
  if (!m || !hoja) return "";
  const puntos: string[] = [];
  let n = 0;
  for (let f = Number(m[3]); f <= Number(m[5]); f++, n++) {
    const v = hoja.getCell(`${m[2]}${f}`);
    const valor = v.result ?? v.value;
    if (valor === null || valor === undefined || valor === "") continue;
    puntos.push(`<c:pt idx="${n}"><c:v>${esc(String(valor))}</c:v></c:pt>`);
  }
  return texto ? `<c:strCache><c:ptCount val="${n}"/>${puntos.join("")}</c:strCache>` : `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${puntos.join("")}</c:numCache>`;
}

function etiquetas(formato: string | undefined, mostrar: boolean, soloPorcentaje = false) {
  const fmt = formato ? `<c:numFmt formatCode="${esc(formato)}" sourceLinked="0"/>` : "";
  return `<c:dLbls>${fmt}<c:showLegendKey val="0"/><c:showVal val="${mostrar && !soloPorcentaje ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${soloPorcentaje ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`;
}

const oscuro = (c: string) => [0, 2, 4].reduce((s, i, k) => s + parseInt(c.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k], 0) < 140;

const formatoDe = (g: Grafica, eje = false) => (eje ? g.formatoEje : undefined) ?? g.formato ?? (g.porcentaje ? (eje ? "0%" : "0.0%") : undefined);

function serieLinea(s: Serie, i: number, g: Grafica, cat: string, libro?: Workbook) {
  const linea = `<a:ln w="28575" cap="rnd">${relleno(s.color)}<a:round/></a:ln>`;
  return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.nombre)}</c:v></c:tx><c:spPr>${linea}</c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr>${relleno(s.color)}<a:ln w="9525">${relleno("FFFFFF")}</a:ln></c:spPr></c:marker>${etiquetas(formatoDe(g), !!g.etiquetas).replace("<c:showLegendKey", '<c:dLblPos val="t"/><c:showLegendKey')}${cat}<c:val><c:numRef><c:f>${esc(s.ref)}</c:f>${copia(libro, s.ref, false)}</c:numRef></c:val><c:smooth val="0"/></c:ser>`;
}

function serieBarras(s: Serie, i: number, g: Grafica, cat: string, libro?: Workbook) {
  return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.nombre)}</c:v></c:tx><c:spPr>${relleno(s.color)}</c:spPr><c:invertIfNegative val="0"/>${etiquetas(formatoDe(g), g.etiquetas ?? g.tipo !== "apiladas")}${cat}<c:val><c:numRef><c:f>${esc(s.ref)}</c:f>${copia(libro, s.ref, false)}</c:numRef></c:val></c:ser>`;
}

function xmlGrafica(g: Grafica, libro?: Workbook): string {
  const cat = `<c:cat><c:strRef><c:f>${esc(g.cat)}</c:f>${copia(libro, g.cat, true)}</c:strRef></c:cat>`;
  let cuerpo: string;
  let leyenda = "";
  if (g.tipo === "pastel" || g.tipo === "dona") {
    const s = g.series[0];
    const puntos = (g.colores ?? PALETA).map((c, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${relleno(c)}<a:ln w="19050">${relleno("FFFFFF")}</a:ln></c:spPr></c:dPt>`).join("");
    // La cifra va dentro de cada parte: blanca sobre los colores oscuros y azul marino sobre los claros.
    const porPunto = (g.colores ?? PALETA)
      .map((c, k) => `<c:dLbl><c:idx val="${k}"/><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000" b="1">${relleno(oscuro(c) ? "FFFFFF" : "132C4B")}</a:defRPr></a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/></c:dLbl>`)
      .join("");
    const serie = `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(s.nombre)}</c:v></c:tx>${puntos}${etiquetas("0%", true, true).replace("<c:dLbls>", `<c:dLbls>${porPunto}`)}${cat}<c:val><c:numRef><c:f>${esc(s.ref)}</c:f>${copia(libro, s.ref, false)}</c:numRef></c:val></c:ser>`;
    cuerpo =
      g.tipo === "pastel"
        ? `<c:pieChart><c:varyColors val="1"/>${serie}<c:firstSliceAng val="0"/></c:pieChart>`
        : `<c:doughnutChart><c:varyColors val="1"/>${serie}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
    leyenda = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>';
  } else {
    const horizontal = g.tipo === "barras" || g.tipo === "apiladas";
    const apilada = g.tipo === "apiladas";
    const esLinea = g.tipo === "lineas";
    const series = g.series.map((s, i) => (esLinea ? serieLinea : serieBarras)(s, i, g, cat, libro)).join("");
    const linea = (c: string) => `<c:spPr><a:ln w="6350">${relleno(c)}</a:ln></c:spPr>`;
    const max = g.maximo ? `<c:max val="${g.maximo}"/><c:min val="0"/>` : "";
    cuerpo =
      (esLinea
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/><c:axId val="50010"/><c:axId val="50020"/></c:lineChart>`
        : `<c:barChart><c:barDir val="${horizontal ? "bar" : "col"}"/><c:grouping val="${apilada ? "stacked" : "clustered"}"/><c:varyColors val="0"/>${series}<c:gapWidth val="50"/>${apilada ? '<c:overlap val="100"/>' : ""}<c:axId val="50010"/><c:axId val="50020"/></c:barChart>`) +
      `<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="${horizontal ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${linea("C5CDD9")}<c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/>${max}</c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "b" : "l"}"/><c:majorGridlines>${linea("E6EAF0")}</c:majorGridlines><c:numFmt formatCode="${esc(formatoDe(g, true) ?? "General")}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:crossAx val="50010"/><c:crosses val="${horizontal ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>`;
    if (g.series.length > 1) leyenda = '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>';
  }
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<c:chartSpace ${NS}><c:roundedCorners val="0"/><c:chart>${titulo(g.titulo)}<c:plotArea><c:layout/>${cuerpo}</c:plotArea>${leyenda}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${relleno("FFFFFF")}<a:ln w="9525">${relleno("D9E2EE")}</a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900">${relleno("3B4660")}</a:defRPr></a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr></c:chartSpace>`
  );
}

/** Un ancla por gráfica dentro del dibujo de la hoja. */
function anclas(graficas: { g: Grafica; rid: string }[], desdeId: number): string {
  return graficas
    .map(({ g, rid }, i) => {
      const [c0, r0, c1, r1] = g.ancla;
      return (
        `<xdr:twoCellAnchor><xdr:from><xdr:col>${c0}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r0}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
        // «descr» es el texto alternativo que leen los lectores de pantalla.
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${desdeId + i}" name="${esc(`Gráfica ${desdeId + i}`)}" descr="${esc(g.titulo)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
      );
    })
    .join("");
}

const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

/**
 * Agrega las gráficas al libro. `hojas` es el orden en que se agregaron las hojas con ExcelJS (sheet1.xml, sheet2.xml…).
 * Si la hoja ya tiene un dibujo (el logo), las gráficas se suman a ese mismo dibujo: Excel solo admite uno por hoja.
 * Con `origen` (el libro de ExcelJS) cada gráfica guarda una copia de sus valores.
 */
export async function inyectarGraficas(libro: Buffer, hojas: string[], graficas: Grafica[], origen?: Workbook): Promise<Buffer> {
  if (!graficas.length) return libro;
  const zip = await JSZip.loadAsync(libro);
  let tipos = await zip.file("[Content_Types].xml")!.async("string");
  let nChart = 0;
  let nDibujo = Math.max(0, ...Object.keys(zip.files).map((f) => Number(/^xl\/drawings\/drawing(\d+)\.xml$/.exec(f)?.[1] ?? 0)));
  for (const [hi, nombre] of hojas.entries()) {
    const propias = graficas.filter((g) => g.hoja === nombre);
    if (!propias.length) continue;
    const conRid: { g: Grafica; rid: string }[] = [];
    let relsDibujo = "";
    for (const g of propias) {
      nChart++;
      zip.file(`xl/charts/chart${nChart}.xml`, xmlGrafica(g, origen));
      tipos = tipos.replace("</Types>", `<Override PartName="/xl/charts/chart${nChart}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`);
      relsDibujo += `<Relationship Id="rIdGraf${nChart}" Type="${relacion("chart")}" Target="../charts/chart${nChart}.xml"/>`;
      conRid.push({ g, rid: `rIdGraf${nChart}` });
    }

    const archivoRels = `xl/worksheets/_rels/sheet${hi + 1}.xml.rels`;
    const relsHoja = await zip.file(archivoRels)?.async("string");
    const previo = relsHoja && /Target="\.\.\/drawings\/(drawing\d+)\.xml"/.exec(relsHoja)?.[1];
    if (previo) {
      const xml = await zip.file(`xl/drawings/${previo}.xml`)!.async("string");
      zip.file(`xl/drawings/${previo}.xml`, xml.replace("</xdr:wsDr>", `${anclas(conRid, 101)}</xdr:wsDr>`));
      const r = `xl/drawings/_rels/${previo}.xml.rels`;
      zip.file(r, (await zip.file(r)!.async("string")).replace("</Relationships>", `${relsDibujo}</Relationships>`));
      continue;
    }

    nDibujo++;
    zip.file(`xl/drawings/drawing${nDibujo}.xml`, `${CAB}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anclas(conRid, 2)}</xdr:wsDr>`);
    zip.file(`xl/drawings/_rels/drawing${nDibujo}.xml.rels`, `${CAB}<Relationships ${RELS}>${relsDibujo}</Relationships>`);
    tipos = tipos.replace("</Types>", `<Override PartName="/xl/drawings/drawing${nDibujo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);

    // La hoja apunta a su dibujo.
    const rel = `<Relationship Id="rIdDib${nDibujo}" Type="${relacion("drawing")}" Target="../drawings/drawing${nDibujo}.xml"/>`;
    zip.file(archivoRels, relsHoja ? relsHoja.replace("</Relationships>", `${rel}</Relationships>`) : `${CAB}<Relationships ${RELS}>${rel}</Relationships>`);
    const archivoHoja = `xl/worksheets/sheet${hi + 1}.xml`;
    let hojaXml = await zip.file(archivoHoja)!.async("string");
    if (!/xmlns:r=/.test(hojaXml)) hojaXml = hojaXml.replace("<worksheet ", '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    // <drawing> va después de márgenes y configuración de página, y antes de legacyDrawing, tableParts y extLst.
    const tag = `<drawing r:id="rIdDib${nDibujo}"/>`;
    const destino = hojaXml.search(/<(legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)[ >/]/);
    hojaXml = destino >= 0 ? hojaXml.slice(0, destino) + tag + hojaXml.slice(destino) : hojaXml.replace("</worksheet>", `${tag}</worksheet>`);
    zip.file(archivoHoja, hojaXml);
  }
  zip.file("[Content_Types].xml", tipos);
  // Excel no usa las entradas de carpeta que agrega el compresor; se quitan para dejar el archivo como lo guarda Excel.
  for (const [ruta, entrada] of Object.entries(zip.files)) if (entrada.dir) delete zip.files[ruta];
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
