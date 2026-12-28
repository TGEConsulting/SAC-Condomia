import { medidasLogo, type Marca } from "@/lib/logo";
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
export async function pdfMulta(o: { marca: Marca; unidad: string; monto: number; vence: string; motivo: string; numero: number | null; fecha: string }) {
  const doc = await PDFDocument.create();
  doc.setTitle(limpio(`Notificación de multa · Unidad ${o.unidad}`));
  doc.setAuthor(limpio(o.marca.nombre));
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.075, 0.173, 0.294);
  const gris = rgb(0.23, 0.27, 0.38);
  const azul = rgb(0.114, 0.435, 0.647);
  const verde = rgb(0.549, 0.773, 0.435);
  const lienzo = rgb(0.933, 0.945, 0.965);
  const largo = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }) : iso);
  const [ANCHO, ALTO, MARGEN] = [612, 792, 56];
  const util = ANCHO - MARGEN * 2;
  let pagina = doc.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;

  const escribir = (texto: string, fuente: PDFFont, tamano: number, color = navy, interlinea = 1.4, x = MARGEN) => {
    for (const r of renglones(limpio(texto), fuente, tamano, ANCHO - MARGEN - x)) {
      if (y < MARGEN + tamano) {
        pagina = doc.addPage([ANCHO, ALTO]);
        y = ALTO - MARGEN;
      }
      pagina.drawText(r, { x, y: y - tamano, size: tamano, font: fuente, color });
      y -= tamano * interlinea;
    }
  };

  // Encabezado: logo a la izquierda y nombre del condominio a su derecha, sobre una franja de color.
  let x0 = MARGEN;
  let bajoLogo = y;
  if (o.marca.logo) {
    try {
      const imagen = await (o.marca.logo.ext === "png" ? doc.embedPng(o.marca.logo.datos) : doc.embedJpg(o.marca.logo.datos));
      const m = medidasLogo(o.marca.logo, 150, 64);
      pagina.drawImage(imagen, { x: MARGEN, y: y - m.height, width: m.width, height: m.height });
      x0 = MARGEN + m.width + 18;
      bajoLogo = y - m.height;
    } catch {
      // Un logo dañado no impide generar la notificación.
    }
  }
  y -= 6;
  escribir(o.marca.nombre, negrita, 18, navy, 1.35, x0);
  escribir("Notificación de multa", negrita, 13, azul, 1.4, x0);
  y = Math.min(y, bajoLogo) - 10;
  pagina.drawRectangle({ x: MARGEN, y, width: util * 0.7, height: 4, color: navy });
  pagina.drawRectangle({ x: MARGEN + util * 0.7, y, width: util * 0.3, height: 4, color: verde });
  y -= 18;

  // Tres recuadros con lo que se busca primero: cuánto, para cuándo y de qué unidad.
  const monto = o.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  const vence = largo(o.vence);
  const hueco = 10;
  const w = (util - hueco * 2) / 3;
  const recuadros: [string, string][] = [["Monto de la multa", monto], ["Fecha límite de pago", vence], ["Unidad", o.unidad]];
  recuadros.forEach(([rotulo, valor], i) => {
    const x = MARGEN + i * (w + hueco);
    pagina.drawRectangle({ x, y: y - 54, width: w, height: 54, color: lienzo });
    pagina.drawRectangle({ x, y: y - 54, width: 4, height: 54, color: i === 0 ? rgb(0.631, 0.149, 0.059) : i === 1 ? rgb(0.941, 0.541, 0.235) : azul });
    pagina.drawText(limpio(rotulo), { x: x + 14, y: y - 19, size: 9, font: negrita, color: gris });
    let tam = 15;
    while (tam > 8 && negrita.widthOfTextAtSize(limpio(valor), tam) > w - 22) tam -= 0.5;
    pagina.drawText(limpio(valor), { x: x + 14, y: y - 41, size: tam, font: negrita, color: navy });
  });
  y -= 74;

  const datos: [string, string][] = [["Fecha de notificación", largo(o.fecha)], ...(o.numero ? ([["Incidencia", `#${o.numero}`]] as [string, string][]) : [])];
  for (const [etiqueta, valor] of datos) {
    pagina.drawText(limpio(`${etiqueta}:`), { x: MARGEN, y: y - 11, size: 11, font: negrita, color: navy });
    pagina.drawText(limpio(valor), { x: MARGEN + 130, y: y - 11, size: 11, font: normal, color: navy });
    y -= 19;
  }
  y -= 10;
  escribir("Motivo", negrita, 12);
  y -= 2;
  escribir(o.motivo, normal, 11, navy, 1.5);
  y -= 16;
  escribir(
    `El importe se cargó al estado de cuenta de la unidad ${o.unidad} y debe cubrirse a más tardar el ${vence}. Para cualquier aclaración, comunícate con la administración del condominio.`,
    normal,
    10,
    gris,
  );
  // Pie en todas las páginas, en el margen inferior.
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.drawText(limpio(`${o.marca.nombre} · Generado por Condomia`), { x: MARGEN, y: 30, size: 8, font: normal, color: gris });
    const n = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(n, { x: ANCHO - MARGEN - normal.widthOfTextAtSize(n, 8), y: 30, size: 8, font: normal, color: gris });
  });

  return Buffer.from(await doc.save()).toString("base64");
}
