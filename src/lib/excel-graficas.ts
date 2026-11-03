import JSZip from "jszip";

/**
 * Gráficas nativas de Excel (barras, columnas, apiladas, pastel y dona) que se inyectan en un libro ya generado
 * con ExcelJS, que no las soporta. Cada gráfica lee sus datos de un rango de celdas, así que se pueden editar en Excel.
 */
export type Serie = { nombre: string; ref: string; color: string };
export type Grafica = {
  hoja: string;
  tipo: "barras" | "columnas" | "apiladas" | "pastel" | "dona";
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
};

export const PALETA = ["1D6FA5", "8CC56F", "FF8A1F", "FFD23F", "132C4B", "7B61C9", "E4572E", "2BB5A5"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const relacion = (tipo: string) => `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tipo}`;
const relleno = (c: string) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;

function titulo(t: string) {
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="es-MX" sz="1200" b="1"/><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`;
}

function etiquetas(porcentaje: boolean | undefined, mostrar: boolean, soloPorcentaje = false) {
  const fmt = porcentaje ? '<c:numFmt formatCode="0.0%" sourceLinked="0"/>' : "";
  return `<c:dLbls>${fmt}<c:showLegendKey val="0"/><c:showVal val="${mostrar && !soloPorcentaje ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${soloPorcentaje ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`;
}

function serieBarras(s: Serie, i: number, g: Grafica, cat: string) {
  return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.nombre)}</c:v></c:tx><c:spPr>${relleno(s.color)}</c:spPr><c:invertIfNegative val="0"/>${etiquetas(g.porcentaje, g.tipo !== "apiladas")}${cat}<c:val><c:numRef><c:f>${esc(s.ref)}</c:f></c:numRef></c:val></c:ser>`;
}

function xmlGrafica(g: Grafica): string {
  const cat = `<c:cat><c:strRef><c:f>${esc(g.cat)}</c:f></c:strRef></c:cat>`;
  let cuerpo: string;
  let leyenda = "";
  if (g.tipo === "pastel" || g.tipo === "dona") {
    const s = g.series[0];
    const puntos = (g.colores ?? PALETA).map((c, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${relleno(c)}</c:spPr></c:dPt>`).join("");
    const serie = `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(s.nombre)}</c:v></c:tx>${puntos}${etiquetas(false, true, true)}${cat}<c:val><c:numRef><c:f>${esc(s.ref)}</c:f></c:numRef></c:val></c:ser>`;
    cuerpo =
      g.tipo === "pastel"
        ? `<c:pieChart><c:varyColors val="1"/>${serie}<c:firstSliceAng val="0"/></c:pieChart>`
        : `<c:doughnutChart><c:varyColors val="1"/>${serie}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
    leyenda = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>';
  } else {
    const horizontal = g.tipo === "barras" || g.tipo === "apiladas";
    const apilada = g.tipo === "apiladas";
    const series = g.series.map((s, i) => serieBarras(s, i, g, cat)).join("");
    const max = g.maximo ? `<c:max val="${g.maximo}"/><c:min val="0"/>` : "";
    cuerpo =
      `<c:barChart><c:barDir val="${horizontal ? "bar" : "col"}"/><c:grouping val="${apilada ? "stacked" : "clustered"}"/><c:varyColors val="0"/>${series}<c:gapWidth val="50"/>${apilada ? '<c:overlap val="100"/>' : ""}<c:axId val="50010"/><c:axId val="50020"/></c:barChart>` +
      `<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="${horizontal ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/>${max}</c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "b" : "l"}"/><c:majorGridlines/><c:numFmt formatCode="${g.porcentaje ? "0%" : "General"}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50010"/><c:crosses val="${horizontal ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>`;
    if (g.series.length > 1) leyenda = '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>';
  }
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<c:chartSpace ${NS}><c:roundedCorners val="0"/><c:chart>${titulo(g.titulo)}<c:plotArea><c:layout/>${cuerpo}</c:plotArea>${leyenda}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${relleno("FFFFFF")}<a:ln w="9525">${relleno("D9E2EE")}</a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr></c:chartSpace>`
  );
}

function xmlDibujo(graficas: { g: Grafica; rid: string }[]): string {
  const anclas = graficas
    .map(({ g, rid }, i) => {
      const [c0, r0, c1, r1] = g.ancla;
      return (
        `<xdr:twoCellAnchor><xdr:from><xdr:col>${c0}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r0}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="${esc(`Gráfica ${i + 1}`)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
      );
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anclas}</xdr:wsDr>`;
}

/** Agrega las gráficas al libro. `hojas` es el orden en que se agregaron las hojas con ExcelJS (sheet1.xml, sheet2.xml…). */
export async function inyectarGraficas(libro: Buffer, hojas: string[], graficas: Grafica[]): Promise<Buffer> {
  if (!graficas.length) return libro;
  const zip = await JSZip.loadAsync(libro);
  let tipos = await zip.file("[Content_Types].xml")!.async("string");
  let nChart = 0;
  let nDibujo = 0;
  for (const [hi, nombre] of hojas.entries()) {
    const propias = graficas.filter((g) => g.hoja === nombre);
    if (!propias.length) continue;
    const archivoHoja = `xl/worksheets/sheet${hi + 1}.xml`;
    nDibujo++;
    const conRid: { g: Grafica; rid: string }[] = [];
    let relsDibujo = "";
    for (const [k, g] of propias.entries()) {
      nChart++;
      zip.file(`xl/charts/chart${nChart}.xml`, xmlGrafica(g));
      tipos = tipos.replace("</Types>", `<Override PartName="/xl/charts/chart${nChart}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`);
      relsDibujo += `<Relationship Id="rId${k + 1}" Type="${relacion("chart")}" Target="../charts/chart${nChart}.xml"/>`;
      conRid.push({ g, rid: `rId${k + 1}` });
    }
    zip.file(`xl/drawings/drawing${nDibujo}.xml`, xmlDibujo(conRid));
    zip.file(`xl/drawings/_rels/drawing${nDibujo}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsDibujo}</Relationships>`);
    tipos = tipos.replace("</Types>", `<Override PartName="/xl/drawings/drawing${nDibujo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);

    // La hoja apunta a su dibujo.
    const archivoRels = `xl/worksheets/_rels/sheet${hi + 1}.xml.rels`;
    const existente = zip.file(archivoRels);
    let rids = 0;
    if (existente) {
      const xml = await existente.async("string");
      rids = (xml.match(/Id="rId(\d+)"/g) ?? []).length;
      zip.file(archivoRels, xml.replace("</Relationships>", `<Relationship Id="rIdDib${nDibujo}" Type="${relacion("drawing")}" Target="../drawings/drawing${nDibujo}.xml"/></Relationships>`));
    } else {
      zip.file(archivoRels, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdDib${nDibujo}" Type="${relacion("drawing")}" Target="../drawings/drawing${nDibujo}.xml"/></Relationships>`);
    }
    void rids;
    let hojaXml = await zip.file(archivoHoja)!.async("string");
    if (!/xmlns:r=/.test(hojaXml)) hojaXml = hojaXml.replace("<worksheet ", '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    // <drawing> va después de márgenes y configuración de página, y antes de legacyDrawing, tableParts y extLst.
    const tag = `<drawing r:id="rIdDib${nDibujo}"/>`;
    const destino = hojaXml.search(/<(legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)[ >/]/);
    hojaXml = destino >= 0 ? hojaXml.slice(0, destino) + tag + hojaXml.slice(destino) : hojaXml.replace("</worksheet>", `${tag}</worksheet>`);
    zip.file(archivoHoja, hojaXml);
  }
  zip.file("[Content_Types].xml", tipos);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
