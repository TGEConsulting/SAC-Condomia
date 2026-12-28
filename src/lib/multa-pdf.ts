import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

/** La fuente estándar del PDF solo admite Latin-1: se cambian comillas y guiones tipográficos y se descarta lo demás (emojis). */
export const limpio = (s: string) =>
  s
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\t/g, " ")
    .replace(/[^\n\x20-\x7E\xA1-\xFF]/g, "");

/** Parte un texto en renglones que caben en `ancho`, respetando los saltos de línea del original. */
export function renglones(texto: string, fuente: PDFFont, tamano: number, ancho: number) {
  const salida: string[] = [];
  for (const parrafo of texto.split("\n")) {
    let linea = "";
    for (const palabra of parrafo.split(" ")) {
      let resto = palabra;
      // Una palabra más larga que el renglón (una liga, por ejemplo) se corta.
      while (fuente.widthOfTextAtSize(resto, tamano) > ancho) {
        let n = resto.length;
        while (n > 1 && fuente.widthOfTextAtSize(resto.slice(0, n), tamano) > ancho) n--;
        if (linea) salida.push(linea);
        salida.push(resto.slice(0, n));
        linea = "";
        resto = resto.slice(n);
      }
      const prueba = linea ? `${linea} ${resto}` : resto;
      if (fuente.widthOfTextAtSize(prueba, tamano) > ancho) {
        salida.push(linea);
        linea = resto;
      } else linea = prueba;
    }
    salida.push(linea);
  }
  return salida;
}

/** Notificación de multa en PDF (tamaño carta), para adjuntarla al correo. Devuelve el archivo en base64. */
export async function pdfMulta(o: { condominio: string; unidad: string; monto: number; vence: string; motivo: string; numero: number | null; fecha: string }) {
  const doc = await PDFDocument.create();
  doc.setTitle(limpio(`Notificación de multa · Unidad ${o.unidad}`));
  doc.setAuthor(limpio(o.condominio));
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.075, 0.173, 0.294);
  const gris = rgb(0.23, 0.27, 0.38);
  const [ANCHO, ALTO, MARGEN] = [612, 792, 56];
  const util = ANCHO - MARGEN * 2;
  let pagina = doc.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;

  const escribir = (texto: string, fuente: PDFFont, tamano: number, color = navy, interlinea = 1.4) => {
    for (const r of renglones(limpio(texto), fuente, tamano, util)) {
      if (y < MARGEN + tamano) {
        pagina = doc.addPage([ANCHO, ALTO]);
        y = ALTO - MARGEN;
      }
      pagina.drawText(r, { x: MARGEN, y: y - tamano, size: tamano, font: fuente, color });
      y -= tamano * interlinea;
    }
  };

  escribir(o.condominio, negrita, 18);
  y -= 2;
  escribir("Administración del condominio", normal, 10, gris);
  y -= 10;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 2, color: navy });
  y -= 22;
  escribir("NOTIFICACIÓN DE MULTA", negrita, 15);
  y -= 8;

  const monto = o.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  const datos: [string, string][] = [
    ["Fecha de notificación", o.fecha],
    ["Unidad", o.unidad],
    ...(o.numero ? ([["Incidencia", `#${o.numero}`]] as [string, string][]) : []),
    ["Monto de la multa", monto],
    ["Fecha límite de pago", o.vence],
  ];
  for (const [etiqueta, valor] of datos) {
    pagina.drawText(limpio(`${etiqueta}:`), { x: MARGEN, y: y - 11, size: 11, font: negrita, color: navy });
    pagina.drawText(limpio(valor), { x: MARGEN + 150, y: y - 11, size: 11, font: normal, color: navy });
    y -= 19;
  }
  y -= 10;
  escribir("Motivo", negrita, 12);
  y -= 2;
  escribir(o.motivo, normal, 11, navy, 1.5);
  y -= 16;
  escribir(
    `El importe se cargó al estado de cuenta de la unidad ${o.unidad} y debe cubrirse a más tardar el ${o.vence}. Para cualquier aclaración, comunícate con la administración del condominio.`,
    normal,
    10,
    gris,
  );
  y -= 14;
  escribir("Documento generado por SAC Condomia · condomia.mx", normal, 8, gris);

  return Buffer.from(await doc.save()).toString("base64");
}
