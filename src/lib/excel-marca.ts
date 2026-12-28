import ExcelJS from "exceljs";
import { inyectarGraficas, type Grafica } from "@/lib/excel-graficas";
import { medidasLogo, type Marca } from "@/lib/logo";

/** Diseño común de todos los archivos de Excel: logo y nombre del condominio, colores de Condomia, tablas, tarjetas y gráficas. */
export const COLOR = {
  marino: "132C4B",
  azul: "1D6FA5",
  verde: "8CC56F",
  verdeOscuro: "25692A",
  naranja: "F08A3C",
  naranjaOscuro: "AD4A08",
  violeta: "7B61C9",
  rojo: "A1260F",
  gris: "3B4660",
  neutro: "C5CDD9",
  linea: "D9DEE7",
  cebra: "F6F8FB",
  lienzo: "EEF1F6",
  azulSuave: "E3EEF6",
  verdeSuave: "E4F2DC",
  ambar: "7A4B00",
  ambarSuave: "FDE9C8",
  rojoSuave: "FDE3DE",
  total: "E1E6EE",
  blanco: "FFFFFF",
} as const;

export const FUENTE = "Calibri";
export const NUM = '#,##0.00;[Red]-#,##0.00;"-"';
/** Sobre fondo oscuro: sin rojo, que no se lee. */
export const NUM_CLARO = '#,##0.00;-#,##0.00;"-"';
export const MILES = '"$"#,##0," mil"';
export const DINERO = '"$"#,##0.00;[Red]-"$"#,##0.00;"-"';
export const DINERO_CORTO = '"$"#,##0;[Red]-"$"#,##0;"$"0';
export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const argb = (c: string) => `FF${c}`;
export const pintar = (c: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: argb(c) } });
/** Letra de una columna (1 = A, 27 = AA). */
export const letra = (n: number): string => (n > 26 ? letra(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
/** Fecha para una celda: a medianoche UTC, para que Excel la lea como día completo. */
export const fechaCelda = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null);
export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const hoyLargo = () => new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" });
const PX_COL = 7.0017; // píxeles por unidad de ancho de columna en Calibri 11

type TipoCol = "texto" | "dinero" | "entero" | "decimal" | "pct" | "fecha" | "mes" | "estado";
export type Columna = { titulo: string; ancho: number; tipo?: TipoCol; suma?: boolean };
type Valor = string | number | Date | null | undefined;

/** Color de cada estado: fondo suave y texto oscuro, siempre con la palabra. */
const ESTADOS: Record<string, [string, string]> = {
  Pagada: [COLOR.verdeSuave, COLOR.verdeOscuro],
  Pagado: [COLOR.verdeSuave, COLOR.verdeOscuro],
  Aprobado: [COLOR.verdeSuave, COLOR.verdeOscuro],
  "Al corriente": [COLOR.verdeSuave, COLOR.verdeOscuro],
  "Desbloqueada por convenio": [COLOR.verdeSuave, COLOR.verdeOscuro],
  "Con convenio": [COLOR.verdeSuave, COLOR.verdeOscuro],
  Respondió: [COLOR.verdeSuave, COLOR.verdeOscuro],
  Parcial: [COLOR.azulSuave, COLOR.azul],
  Abonó: [COLOR.azulSuave, COLOR.azul],
  "Pagó lo anterior": [COLOR.azulSuave, COLOR.azul],
  Nueva: [COLOR.ambarSuave, COLOR.ambar],
  "Sin pago": [COLOR.rojoSuave, COLOR.rojo],
  Pendiente: [COLOR.ambarSuave, COLOR.ambar],
  "Próxima a bloquearse": [COLOR.ambarSuave, COLOR.ambar],
  "Sin responder": [COLOR.ambarSuave, COLOR.ambar],
  Atrasado: [COLOR.ambarSuave, COLOR.ambar],
  "Falta el primer pago": [COLOR.ambarSuave, COLOR.ambar],
  "Por autorizar": [COLOR.ambarSuave, COLOR.ambar],
  "Bloqueada otra vez": [COLOR.rojoSuave, COLOR.rojo],
  "No cumplió": [COLOR.rojoSuave, COLOR.rojo],
  Vencida: [COLOR.rojoSuave, COLOR.rojo],
  Bloqueada: [COLOR.rojoSuave, COLOR.rojo],
  Rechazado: [COLOR.rojoSuave, COLOR.rojo],
};

const FORMATO: Partial<Record<TipoCol, string>> = { dinero: NUM, entero: "#,##0", decimal: "0.00", pct: "0.0%", fecha: "dd/mm/yyyy", mes: "mmm yyyy" };

export type Tarjeta = { rotulo: string; valor: string | number; formato?: string; nota?: string; color?: string; alerta?: boolean };

/** Libro de Excel con la imagen del condominio. Las gráficas se agregan al final, cuando ya están todas las hojas. */
export class LibroMarca {
  readonly wb = new ExcelJS.Workbook();
  readonly graficas: Grafica[] = [];
  private readonly orden: string[] = [];
  private idLogo: number | null = null;

  constructor(readonly marca: Marca) {
    this.wb.creator = "Condomia";
    this.wb.title = marca.nombre;
    this.wb.created = new Date();
    this.wb.calcProperties.fullCalcOnLoad = true;
    if (marca.logo) this.idLogo = this.wb.addImage({ buffer: marca.logo.datos as unknown as ExcelJS.Buffer, extension: marca.logo.ext });
  }

  /** Hoja nueva, lista para imprimirse a lo ancho de la página con número de página y nombre del condominio. */
  hoja(nombre: string, o: { color?: string; vertical?: boolean; unaPagina?: boolean; oculta?: boolean } = {}) {
    this.orden.push(nombre);
    return this.wb.addWorksheet(nombre, {
      state: o.oculta ? "hidden" : "visible",
      views: [{ showGridLines: false }],
      properties: { tabColor: { argb: argb(o.color ?? COLOR.neutro) }, defaultRowHeight: 16 },
      pageSetup: {
        paperSize: 1 as unknown as ExcelJS.PaperSize, // carta
        orientation: o.vertical ? "portrait" : "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: o.unaPagina ? 1 : 0,
        horizontalCentered: true,
        margins: { left: 0.4, right: 0.4, top: 0.45, bottom: 0.6, header: 0.2, footer: 0.3 },
      },
      headerFooter: { oddFooter: `&L&8&K3B4660${this.marca.nombre.replace(/&/g, "&&")}&C&8&K3B4660Condomia&R&8&K3B4660Página &P de &N` },
    });
  }

  /**
   * Encabezado: logo a la izquierda, nombre del condominio, título y nota, cerrado con una franja de color.
   * Ocupa los renglones 1 a 5 y deja libre el 6. Va después de fijar el ancho de las columnas.
   */
  encabezado(ws: ExcelJS.Worksheet, titulo: string, nota: string, columnas: number) {
    ws.getRow(1).height = 6;
    [21, 21, 16].forEach((h, i) => (ws.getRow(2 + i).height = h));
    ws.getRow(5).height = 5;
    ws.getRow(6).height = 8;
    let col = 1;
    if (this.marca.logo && this.idLogo !== null) {
      const m = medidasLogo(this.marca.logo, 150, 70);
      ws.addImage(this.idLogo, { tl: { col: 0.12, row: 1.05 } as ExcelJS.Anchor, ext: m, editAs: "oneCell" });
      // El texto empieza en la primera columna que queda libre a la derecha del logo.
      for (let px = 0; px < m.width + 18 && col < columnas + 1; col++) px += (ws.getColumn(col).width ?? 9) * PX_COL + 5;
    }
    const poner = (fila: number, texto: string, font: Partial<ExcelJS.Font>) => {
      const c = ws.getCell(fila, col);
      c.value = texto;
      c.font = { name: FUENTE, ...font };
      c.alignment = { vertical: "middle", horizontal: "left" };
    };
    poner(2, this.marca.nombre, { bold: true, size: 16, color: { argb: argb(COLOR.marino) } });
    poner(3, titulo, { bold: true, size: 12, color: { argb: argb(COLOR.azul) } });
    poner(4, nota, { size: 10, color: { argb: argb(COLOR.gris) } });
    for (let c = 1; c <= columnas; c++) ws.getCell(5, c).fill = pintar(c <= Math.max(1, Math.round(columnas * 0.7)) ? COLOR.marino : COLOR.verde);
  }

  /** Hoja completa con encabezado y una tabla: filtro, renglones alternados, totales que respetan el filtro e impresión con títulos repetidos. */
  hojaTabla(nombre: string, o: { titulo: string; nota?: string; columnas: Columna[]; filas: Valor[][]; total?: Valor[]; vacio?: string; color?: string; vertical?: boolean; sinFiltro?: boolean; fijas?: number }) {
    const ws = this.hoja(nombre, { color: o.color, vertical: o.vertical });
    o.columnas.forEach((c, i) => (ws.getColumn(i + 1).width = c.ancho));
    this.encabezado(ws, o.titulo, o.nota ?? `Al ${hoyLargo()}`, o.columnas.length);
    const r = this.tabla(ws, 7, o);
    ws.views = [{ state: "frozen", ySplit: 7, xSplit: o.fijas ?? 0, showGridLines: false }];
    ws.pageSetup.printTitlesRow = "7:7";
    return { ws, ...r };
  }

  /** Dibuja una tabla a partir del renglón `fila`. Devuelve dónde quedaron los datos. */
  tabla(ws: ExcelJS.Worksheet, fila: number, o: { columnas: Columna[]; filas: Valor[][]; total?: Valor[]; vacio?: string; sinFiltro?: boolean; desde?: number }) {
    const c0 = o.desde ?? 1;
    const n = o.columnas.length;
    const enc = ws.getRow(fila);
    o.columnas.forEach((c, i) => (enc.getCell(c0 + i).value = c.titulo));
    this.filaEncabezado(ws, fila, c0, n);
    // El título de una columna va alineado igual que sus datos.
    o.columnas.forEach((c, i) => (enc.getCell(c0 + i).alignment = { vertical: "middle", wrapText: true, horizontal: alinear(c.tipo) }));
    const ini = fila + 1;
    o.filas.forEach((valores, k) => {
      const r = ws.getRow(ini + k);
      o.columnas.forEach((c, i) => {
        const celda = r.getCell(c0 + i);
        const v = valores[i];
        celda.value = v === "" || v === undefined ? null : (v as ExcelJS.CellValue);
        estilar(celda, c.tipo);
        if (k % 2) celda.fill = pintar(COLOR.cebra);
        const estado = c.tipo === "estado" && typeof v === "string" ? ESTADOS[v] : undefined;
        if (estado) {
          celda.fill = pintar(estado[0]);
          celda.font = { name: FUENTE, size: 10, bold: true, color: { argb: argb(estado[1]) } };
        }
      });
    });
    const fin = ini + o.filas.length - 1;
    if (!o.filas.length) {
      const celda = ws.getCell(ini, c0);
      celda.value = o.vacio ?? "Sin registros.";
      celda.font = { name: FUENTE, size: 10, italic: true, color: { argb: argb(COLOR.gris) } };
      return { cabecera: fila, ini, fin: ini, total: null as number | null, sig: ini + 2 };
    }
    let total: number | null = null;
    if (o.total) {
      total = fin + 1;
      const r = ws.getRow(total);
      o.columnas.forEach((c, i) => {
        const celda = r.getCell(c0 + i);
        const v = o.total![i];
        // SUBTOTAL suma solo lo que se ve: al filtrar, el total cambia con el filtro.
        celda.value = c.suma ? { formula: `SUBTOTAL(109,${letra(c0 + i)}${ini}:${letra(c0 + i)}${fin})`, result: Number(v ?? 0) } : ((v ?? null) as ExcelJS.CellValue);
        estilar(celda, c.tipo === "fecha" || c.tipo === "mes" ? "texto" : c.tipo);
      });
      this.filaTotal(ws, total, c0, n);
    }
    if (!o.sinFiltro) ws.autoFilter = { from: { row: fila, column: c0 }, to: { row: fin, column: c0 + n - 1 } };
    return { cabecera: fila, ini, fin, total, sig: (total ?? fin) + 2 };
  }

  filaEncabezado(ws: ExcelJS.Worksheet, fila: number, c0: number, n: number) {
    const r = ws.getRow(fila);
    r.height = 30;
    for (let i = 0; i < n; i++) {
      const c = r.getCell(c0 + i);
      c.font = { name: FUENTE, size: 10, bold: true, color: { argb: argb(COLOR.blanco) } };
      c.fill = pintar(COLOR.marino);
      c.alignment = { horizontal: i ? "center" : "left", vertical: "middle", wrapText: true };
    }
  }

  filaTotal(ws: ExcelJS.Worksheet, fila: number, c0: number, n: number, fuerte = false) {
    const r = ws.getRow(fila);
    r.height = 20;
    for (let i = 0; i < n; i++) {
      const c = r.getCell(c0 + i);
      c.font = { name: FUENTE, size: 10, bold: true, color: { argb: argb(fuerte ? COLOR.blanco : COLOR.marino) } };
      c.fill = pintar(fuerte ? COLOR.marino : COLOR.total);
      c.border = { top: { style: "medium", color: { argb: argb(COLOR.marino) } } };
      c.alignment = { ...c.alignment, vertical: "middle" };
      if (fuerte && c.numFmt === NUM) c.numFmt = NUM_CLARO;
    }
  }

  /** Línea fina bajo cada renglón con datos y títulos repetidos al imprimir, para hojas que no usan `hojaTabla`. */
  lineas(ws: ExcelJS.Worksheet, desde: number) {
    ws.eachRow((r, n) => {
      if (n >= desde) r.eachCell((c) => (c.border = { ...c.border, bottom: { style: "thin", color: { argb: argb(COLOR.linea) } } }));
    });
    ws.pageSetup.printTitlesRow = `${desde - 1}:${desde - 1}`;
  }

  /** Agrega una gráfica a la hoja. `ancla` = [columna inicial, renglón inicial, columna final, renglón final], base 0. */
  grafica(g: Grafica) {
    this.graficas.push(g);
  }

  async terminar(): Promise<Buffer> {
    // Una sola letra en todo el libro: lo que no dice cuál usa, la toma de aquí (si no, algunos programas ponen otra).
    this.wb.eachSheet((ws) => ws.eachRow((r) => r.eachCell((c) => {
      if (!c.font?.name) c.font = { size: 10, ...c.font, name: FUENTE };
    })));
    const buf = Buffer.from(await this.wb.xlsx.writeBuffer());
    return inyectarGraficas(buf, this.orden, this.graficas, this.wb);
  }
}

const alinear = (t?: TipoCol): "left" | "center" | "right" => (t === "dinero" || t === "decimal" || t === "pct" ? "right" : t === "entero" || t === "fecha" || t === "mes" || t === "estado" ? "center" : "left");

function estilar(c: ExcelJS.Cell, tipo?: TipoCol) {
  c.font = { name: FUENTE, size: 10, color: { argb: argb(COLOR.marino) } };
  c.alignment = { vertical: "middle", horizontal: alinear(tipo), wrapText: !tipo || tipo === "texto" };
  c.border = { bottom: { style: "thin", color: { argb: argb(COLOR.linea) } } };
  const f = tipo && FORMATO[tipo];
  if (f) c.numFmt = f;
}

/**
 * Tablero tipo Power BI: fondo gris claro, una fila de tarjetas con los indicadores y las gráficas en cuadrícula debajo.
 * `n` tarjetas del mismo ancho; las gráficas se colocan por número de tarjeta (`grafica(0, 2, …)` va de la primera a la segunda).
 */
export class Tablero {
  readonly ws: ExcelJS.Worksheet;
  private fila = 11;
  private readonly columnas: number;

  constructor(private readonly libro: LibroMarca, readonly nombre: string, o: { titulo: string; nota?: string; tarjetas: Tarjeta[] }) {
    const n = o.tarjetas.length;
    const ws = (this.ws = libro.hoja(nombre, { color: COLOR.azul, unaPagina: true, vertical: true }));
    this.columnas = 1 + n * 3;
    ws.getColumn(1).width = 2;
    const ancho = Math.max(9, 150 / n / 2 - 1);
    for (let k = 0; k < n; k++) {
      ws.getColumn(2 + k * 3).width = ancho;
      ws.getColumn(3 + k * 3).width = ancho;
      ws.getColumn(4 + k * 3).width = 2;
    }
    libro.encabezado(ws, o.titulo, o.nota ?? `Al ${hoyLargo()}`, this.columnas);
    o.tarjetas.forEach((t, k) => this.tarjeta(t, 2 + k * 3));
    ws.getRow(7).height = 20;
    ws.getRow(8).height = 32;
    ws.getRow(9).height = 20;
    ws.getRow(10).height = 10;
    ws.views = [{ state: "frozen", ySplit: 5, showGridLines: false, zoomScale: 90 }];
  }

  private tarjeta(t: Tarjeta, col: number) {
    const color = t.color ?? COLOR.azul;
    for (const f of [7, 8, 9]) {
      this.ws.mergeCells(f, col, f, col + 1);
      for (const c of [col, col + 1]) {
        const celda = this.ws.getCell(f, c);
        celda.fill = pintar(COLOR.blanco);
        celda.border = {
          left: { style: "thick", color: { argb: argb(color) } },
          ...(f === 7 ? { top: { style: "thin", color: { argb: argb(COLOR.linea) } } } : {}),
          ...(f === 9 ? { bottom: { style: "thin", color: { argb: argb(COLOR.linea) } } } : {}),
          right: { style: "thin", color: { argb: argb(COLOR.linea) } },
        };
      }
    }
    const poner = (f: number, v: string | number | null, font: Partial<ExcelJS.Font>) => {
      const c = this.ws.getCell(f, col);
      c.value = v;
      c.font = { name: FUENTE, ...font };
      c.alignment = { horizontal: "left", vertical: "middle", indent: 1, shrinkToFit: true };
      return c;
    };
    poner(7, t.rotulo, { size: 10, bold: true, color: { argb: argb(COLOR.gris) } });
    const v = poner(8, t.valor, { size: 20, bold: true, color: { argb: argb(t.alerta ? COLOR.rojo : COLOR.marino) } });
    if (t.formato) v.numFmt = t.formato;
    poner(9, t.nota ?? null, { size: 9, color: { argb: argb(COLOR.gris) } });
  }

  /** Coloca varias gráficas en un mismo renglón de la cuadrícula. `desde` y `hasta` son tarjetas (hasta no se incluye). */
  renglon(alto: number, graficas: (Omit<Grafica, "hoja" | "ancla"> & { desde: number; hasta: number })[]) {
    for (const { desde, hasta, ...g } of graficas) this.libro.grafica({ ...g, hoja: this.nombre, ancla: [1 + desde * 3, this.fila - 1, hasta * 3, this.fila - 1 + alto] });
    this.fila += alto + 1;
  }

  /** Nota al pie del tablero. Pinta el fondo gris hasta ahí: se llama al final. */
  cerrar(nota?: string) {
    if (nota) {
      const c = this.ws.getCell(this.fila, 2);
      this.ws.mergeCells(this.fila, 2, this.fila, this.columnas - 1);
      c.value = nota;
      c.font = { name: FUENTE, size: 9, italic: true, color: { argb: argb(COLOR.gris) } };
      c.alignment = { wrapText: true, vertical: "top" };
      this.ws.getRow(this.fila).height = 28;
    }
    for (let f = 6; f <= this.fila; f++)
      for (let c = 1; c <= this.columnas; c++) {
        const celda = this.ws.getCell(f, c);
        if (celda.fill?.type !== "pattern" || celda.fill.pattern === "none") celda.fill = pintar(COLOR.lienzo);
      }
    this.ws.pageSetup.printArea = `A1:${letra(this.columnas)}${this.fila}`;
  }
}

/** Hoja con las cifras que alimentan las gráficas: si se cambia un dato ahí, la gráfica se actualiza. */
export class HojaDatos {
  private readonly ws: ExcelJS.Worksheet;
  private fila = 7;
  private readonly nombre = "Datos de gráficas";
  constructor(private readonly libro: LibroMarca) {
    this.ws = libro.hoja(this.nombre);
    this.ws.getColumn(1).width = 44;
    for (let i = 2; i <= 8; i++) this.ws.getColumn(i).width = 18;
    libro.encabezado(this.ws, "Datos de las gráficas", "Si cambias una cifra aquí, la gráfica se actualiza.", 8);
  }
  agregar(titulo: string, columnas: Columna[], filas: Valor[][]) {
    const t = this.ws.getCell(this.fila, 1);
    t.value = titulo;
    t.font = { name: FUENTE, size: 11, bold: true, color: { argb: argb(COLOR.azul) } };
    const r = this.libro.tabla(this.ws, this.fila + 1, { columnas, filas, sinFiltro: true });
    this.fila = r.sig;
    return { col: (c: number) => `'${this.nombre}'!$${letra(c)}$${r.ini}:$${letra(c)}$${r.fin}` };
  }
}

/** Respuesta de descarga de un Excel. El nombre conserva acentos en los navegadores actuales. */
export function descargarExcel(buf: Buffer, nombre: string) {
  const limpio = nombre.replace(/[\\/:*?"<>|\r\n]/g, " ").replace(/\s+/g, " ").trim();
  const ascii = limpio.normalize("NFD").replace(/[^\x20-\x7e]/g, "");
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": TIPO_XLSX, "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(limpio)}`, "Cache-Control": "no-store" },
  });
}
