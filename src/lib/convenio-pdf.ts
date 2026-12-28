import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { cargarConvenio, type Convenio } from "./convenios";
import { fechaHora } from "./fechas";
import { limpio, renglones } from "./multa-pdf";

/** Convenio de pago en PDF (tamaño carta): el texto que se firmó, tal cual, y las firmas. Sin firma digital deja los espacios para firmar en papel. */
export async function pdfConvenio(c: Convenio): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(limpio(`Convenio de pago · Casa ${c.unidad}`));
  doc.setAuthor(limpio(c.condominio));
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.075, 0.173, 0.294);
  const gris = rgb(0.23, 0.27, 0.38);
  const [ANCHO, ALTO, MARGEN] = [612, 792, 56];
  const util = ANCHO - MARGEN * 2;
  let pagina = doc.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;
  const lugar = (alto: number) => {
    if (y - alto >= MARGEN) return;
    pagina = doc.addPage([ANCHO, ALTO]);
    y = ALTO - MARGEN;
  };
  const escribir = (texto: string, fuente: PDFFont, tamano: number, color = navy, interlinea = 1.4) => {
    for (const r of renglones(limpio(texto), fuente, tamano, util)) {
      lugar(tamano);
      pagina.drawText(r, { x: MARGEN, y: y - tamano, size: tamano, font: fuente, color });
      y -= tamano * interlinea;
    }
  };

  const [titulo, condominio, ...resto] = (c.texto ?? "").split("\n");
  escribir(condominio, negrita, 11, gris);
  escribir(titulo, negrita, 17);
  y -= 6;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 2, color: navy });
  y -= 14;
  for (const parrafo of resto.join("\n").split("\n\n")) {
    escribir(parrafo, normal, 10.5, navy, 1.38);
    y -= 7;
  }

  const autorizado = !!c.autoriza && ["autorizado", "incumplido", "cumplido"].includes(c.estado);
  lugar(130);
  y -= 78;
  const mitad = util / 2 + MARGEN + 12;
  const largo = util / 2 - 12;
  if (c.firma) {
    try {
      const imagen = await doc.embedPng(c.firma);
      const escala = Math.min(170 / imagen.width, 72 / imagen.height);
      pagina.drawImage(imagen, { x: MARGEN + 10, y: y + 3, width: imagen.width * escala, height: imagen.height * escala });
    } catch {
      // Sin la imagen quedan la fecha y la huella del texto firmado
    }
  }
  const pie = (x: number, lineas: string[]) => {
    pagina.drawLine({ start: { x, y }, end: { x: x + largo, y }, thickness: 1, color: navy });
    let abajo = y - 13;
    for (const [i, l] of lineas.entries()) {
      for (const r of renglones(limpio(l), i ? normal : negrita, i ? 8.5 : 10, largo)) {
        pagina.drawText(r, { x, y: abajo, size: i ? 8.5 : 10, font: i ? normal : negrita, color: i ? gris : navy });
        abajo -= 12;
      }
    }
    return abajo;
  };
  const a = pie(MARGEN, [c.propietario ?? "Propietario", `Propietario de la casa ${c.unidad}`, ...(c.firma && c.firmado_en ? [`Firmó en Condomia el ${fechaHora(c.firmado_en)}`] : ["Nombre, firma y fecha"])]);
  const b = pie(mitad, autorizado ? [c.autoriza!, `Autorizó como ${c.autorizado_como}`, `En Condomia, el ${fechaHora(c.resuelto_en!)}`] : ["Por la Mesa Directiva", "Nombre, cargo, firma y fecha"]);
  y = Math.min(a, b) - 14;

  // Si se autorizó después de la primera fecha, el calendario vigente ya no es el del texto firmado
  if (autorizado && c.pagos.length && !(c.texto ?? "").includes(fechaTexto(c.pagos[0].vence))) {
    escribir("Calendario vigente, recorrido al autorizarse el convenio", negrita, 10);
    escribir(c.pagos.map((p) => `Pago ${p.numero}: ${p.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}, ${fechaTexto(p.vence)}.`).join("\n"), normal, 10, navy);
    y -= 8;
  }
  const estado: Partial<Record<Convenio["estado"], string>> = { rechazado: "No autorizado.", cancelado: "Cancelado.", incumplido: "Terminado por incumplimiento.", solicitado: "Todavía sin autorizar.", contrapropuesta: "Todavía sin autorizar." };
  if (estado[c.estado]) escribir(estado[c.estado]!, negrita, 10, gris);
  escribir(`Huella del texto firmado (SHA-256): ${c.texto_hash}`, normal, 7.5, gris);
  escribir("Documento generado por SAC Condomia · condomia.mx", normal, 7.5, gris);
  return doc.save();
}

const fechaTexto = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} de ${["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][m - 1]} de ${a}`;
};

/** Respuesta con el PDF. La base decide quién puede verlo: si no puede, el convenio no se encuentra. */
export async function responderPdfConvenio(supabase: SupabaseClient, id: string) {
  const c = await cargarConvenio(supabase, id);
  if (!c) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(await pdfConvenio(c)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Convenio casa ${c.unidad.replace(/[^\w-]/g, "")}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
