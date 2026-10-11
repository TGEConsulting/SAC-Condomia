import ExcelJS from "exceljs";

export type GastoImportado = { fecha: string; concepto: string; tipo: "fijo" | "variable" | "otro"; sub: string; monto: number };
export type ResultadoLectura = { filas: GastoImportado[]; problemas: number[]; error?: string };

export const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function aFecha(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s); // dd/mm/aaaa
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

function valorDe(row: ExcelJS.Row, n?: number): unknown {
  if (!n) return "";
  const v = row.getCell(n).value;
  // Celdas con fórmula: se usa el resultado calculado
  if (v && typeof v === "object" && !(v instanceof Date) && "result" in v) return (v as { result: unknown }).result;
  return v ?? "";
}

/**
 * Lee gastos de un .xlsx o .csv con las columnas Fecha, Concepto, Categoría (GASTOS FIJOS / VARIABLES),
 * Sub-categoría y Monto en la primera fila (el formato de la base de gastos). Se usa la primera hoja que las tenga.
 */
export async function leerGastos(buffer: Buffer, nombreArchivo: string): Promise<ResultadoLectura> {
  const wb = new ExcelJS.Workbook();
  try {
    if (/\.csv$/i.test(nombreArchivo)) {
      const { Readable } = await import("node:stream");
      await wb.csv.read(Readable.from([buffer.toString("utf8").replace(/^﻿/, "")]));
    } else {
      await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    }
  } catch {
    return { filas: [], problemas: [], error: "No se pudo leer el archivo. Usa un .xlsx o un .csv." };
  }

  let hoja: ExcelJS.Worksheet | undefined;
  let cols: Record<string, number> = {};
  for (const ws of wb.worksheets) {
    const mapa: Record<string, number> = {};
    ws.getRow(1).eachCell((c, n) => {
      const t = sinAcentos(String(c.value ?? ""));
      if (t === "fecha") mapa.fecha = n;
      else if (t === "concepto") mapa.concepto = n;
      else if (t === "categoria") mapa.categoria = n;
      else if (t === "sub-categoria" || t === "subcategoria" || t === "sub categoria") mapa.sub = n;
      else if (t === "monto" || t === "importe") mapa.monto = n;
    });
    if (mapa.fecha && mapa.concepto && mapa.monto && (mapa.sub || mapa.categoria)) {
      hoja = ws;
      cols = mapa;
      break;
    }
  }
  if (!hoja) {
    return { filas: [], problemas: [], error: "No encontré las columnas Fecha, Concepto, Categoría, Sub-categoría y Monto en la primera fila." };
  }

  const filas: GastoImportado[] = [];
  const problemas: number[] = [];
  hoja.eachRow((row, n) => {
    if (n === 1) return;
    const fecha = aFecha(valorDe(row, cols.fecha));
    const concepto = String(valorDe(row, cols.concepto) ?? "").trim();
    const monto = Number(String(valorDe(row, cols.monto)).replace(/[$,\s]/g, ""));
    if (!concepto && !fecha && !monto) return; // fila vacía
    if (!fecha || !concepto || !(monto > 0)) {
      problemas.push(n);
      return;
    }
    const cat = sinAcentos(String(valorDe(row, cols.categoria) ?? ""));
    filas.push({
      fecha,
      concepto: concepto.slice(0, 200),
      tipo: cat.includes("fijo") ? "fijo" : cat.includes("variable") ? "variable" : "otro",
      sub: String(valorDe(row, cols.sub) ?? "").trim() || "Varios",
      monto,
    });
  });
  return { filas, problemas };
}
