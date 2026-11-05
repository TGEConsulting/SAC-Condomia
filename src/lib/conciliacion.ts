import ExcelJS from "exceljs";
import { createHash } from "node:crypto";

export type Movimiento = { fecha: string; descripcion: string; referencia: string; monto: number; saldo: number | null; huella: string };

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.replace(/[$\s]/g, "").replace(/,/g, "");
  if (!t || t === "-") return null;
  const neg = /^\(.*\)$/.test(t) || t.startsWith("-");
  const n = Number(t.replace(/[()\-]/g, ""));
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

function fechaISO(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  if (typeof v !== "string") return null;
  const t = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(t);
  if (m) {
    const a = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  const meses: Record<string, string> = { ene: "01", feb: "02", mar: "03", abr: "04", may: "05", jun: "06", jul: "07", ago: "08", sep: "09", oct: "10", nov: "11", dic: "12" };
  m = /^(\d{1,2})[ /-]([a-zA-Z]{3})[a-zA-Z]*[ /-](\d{2,4})/.exec(sinAcentos(t));
  if (m && meses[m[2]]) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${meses[m[2]]}-${m[1].padStart(2, "0")}`;
  return null;
}

/** Divide una línea de CSV respetando comillas. */
function lineaCsv(linea: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (q && linea[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === sep && !q) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

async function leerFilas(nombre: string, bytes: Uint8Array): Promise<unknown[][]> {
  if (/\.csv$/i.test(nombre) || /\.txt$/i.test(nombre)) {
    const texto = new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim());
    const sep = (lineas[0]?.split(";").length ?? 0) > (lineas[0]?.split(",").length ?? 0) ? ";" : ",";
    return lineas.map((l) => lineaCsv(l, sep));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  const filas: unknown[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    filas.push(row.values ? (row.values as unknown[]).slice(1).map((v) => (v && typeof v === "object" && !(v instanceof Date) && "result" in v ? (v as { result: unknown }).result : v && typeof v === "object" && !(v instanceof Date) && "text" in v ? (v as { text: unknown }).text : v)) : []);
  });
  return filas;
}

/** Lee un estado de cuenta bancario (CSV o Excel) y devuelve sus movimientos normalizados. */
export async function leerEstadoBancario(nombre: string, bytes: Uint8Array): Promise<{ movimientos: Movimiento[]; error?: string; aviso?: string }> {
  if (/\.pdf$/i.test(nombre)) {
    if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) return { movimientos: [], error: "El archivo no es un PDF válido." };
    const { leerEstadoBancarioPdf } = await import("@/lib/conciliacion-pdf");
    return leerEstadoBancarioPdf(bytes);
  }
  const filas = await leerFilas(nombre, bytes);
  const esFecha = (s: string) => /fecha/.test(s);
  const esMonto = (s: string) => /(abono|cargo|importe|monto|deposito|retiro|egreso|ingreso)/.test(s);
  const idx = filas.slice(0, 25).findIndex((f) => f.some((c) => esFecha(sinAcentos(String(c ?? "")))) && f.some((c) => esMonto(sinAcentos(String(c ?? "")))));
  if (idx < 0) return { movimientos: [], error: "No encontré los encabezados (Fecha y Abono/Cargo o Importe) en el archivo." };
  const enc = filas[idx].map((c) => sinAcentos(String(c ?? "")));
  const col = (re: RegExp, excluir?: number) => enc.findIndex((c, i) => re.test(c) && i !== excluir);
  const cFecha = col(/fecha/);
  const cDesc = col(/(descripcion|concepto|detalle|movimiento|leyenda)/);
  const cRef = col(/(referencia|clave|folio|rastreo)/);
  const cAbono = col(/(abono|deposito|ingreso)/);
  const cCargo = col(/(cargo|retiro|egreso)/);
  const cImporte = col(/(importe|monto)/);
  const cSaldo = col(/saldo/);

  const vistos = new Map<string, number>();
  const movimientos: Movimiento[] = [];
  for (const f of filas.slice(idx + 1)) {
    const fecha = fechaISO(f[cFecha]);
    if (!fecha) continue;
    let monto: number | null = null;
    if (cAbono >= 0 || cCargo >= 0) {
      const ab = cAbono >= 0 ? numero(f[cAbono]) : null;
      const ca = cCargo >= 0 ? numero(f[cCargo]) : null;
      monto = (ab ?? 0) - Math.abs(ca ?? 0);
      if (ab === null && ca === null) monto = null;
    } else if (cImporte >= 0) monto = numero(f[cImporte]);
    if (monto === null || Math.abs(monto) < 0.005) continue;
    monto = Math.round(monto * 100) / 100;
    const descripcion = cDesc >= 0 ? String(f[cDesc] ?? "").replace(/\s+/g, " ").trim().slice(0, 200) : "";
    const referencia = cRef >= 0 ? String(f[cRef] ?? "").trim().slice(0, 80) : "";
    const saldo = cSaldo >= 0 ? numero(f[cSaldo]) : null;
    const base = `${fecha}|${monto}|${descripcion}|${referencia}|${saldo ?? ""}`;
    const n = (vistos.get(base) ?? 0) + 1; // dos movimientos idénticos el mismo día siguen siendo dos
    vistos.set(base, n);
    movimientos.push({ fecha, descripcion, referencia, monto, saldo, huella: createHash("sha1").update(`${base}|${n}`).digest("hex") });
  }
  if (!movimientos.length) return { movimientos: [], error: "El archivo no tiene movimientos con fecha e importe." };
  return { movimientos };
}

const dias = (a: string, b: string) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000;

export type Candidato = { tipo: "abono" | "gasto" | "ingreso"; id: string; etiqueta: string; monto: number; fecha: string };

/** Mejor candidato por monto exacto y cercanía de fecha, sin repetir los ya conciliados. */
export function sugerir(m: { monto: number; fecha: string }, candidatos: Candidato[], tolerancia: number): Candidato[] {
  return candidatos
    .filter((c) => Math.abs(c.monto - Math.abs(m.monto)) < 0.01 && dias(c.fecha, m.fecha) <= tolerancia)
    .sort((a, b) => dias(a.fecha, m.fecha) - dias(b.fecha, m.fecha));
}
