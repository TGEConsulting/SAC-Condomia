import ExcelJS from "exceljs";
import { sinAcentos } from "@/lib/importar";
import { clabeValida } from "@/lib/proveedores";

/** Una fila de la plantilla de proveedores. Los campos vacíos vienen como null (no borran lo que ya existe). */
export type ProveedorImportado = {
  fila: number;
  nombre: string;
  empresa: string | null;
  servicio: string | null;
  telefono: string | null;
  identificacion: string | null;
  unidades: string[] | null;
  dias: number[] | null;
  hora_desde: string | null;
  hora_hasta: string | null;
  notas: string | null;
  fiscales: { razon_social: string | null; rfc: string | null; banco: string | null; titular: string | null; clabe: string | null; cuenta: string | null };
  pago: { cada: number; inicio: string; dia: number; monto: number } | null;
};

/** problemas: filas que no se importan. avisos: filas que sí se importan, pero sin su pago programado. */
export type LecturaProveedores = { filas: ProveedorImportado[]; problemas: string[]; avisos: string[]; error?: string };

/** Encabezado normalizado → campo. Los días usan el índice de DIAS (0 = domingo). */
const COLUMNAS: Record<string, string> = {
  "nombre del contacto": "nombre",
  nombre: "nombre",
  empresa: "empresa",
  servicio: "servicio",
  telefono: "telefono",
  identificacion: "identificacion",
  unidades: "unidades",
  dom: "dia_0",
  lun: "dia_1",
  mar: "dia_2",
  mie: "dia_3",
  jue: "dia_4",
  vie: "dia_5",
  sab: "dia_6",
  "hora entrada": "hora_desde",
  "hora de entrada": "hora_desde",
  "hora salida": "hora_hasta",
  "hora de salida": "hora_hasta",
  "razon social": "razon_social",
  rfc: "rfc",
  banco: "banco",
  "titular de la cuenta": "titular",
  titular: "titular",
  clabe: "clabe",
  "numero de cuenta": "cuenta",
  "frecuencia de pago": "frecuencia",
  "primer mes de pago": "mes_inicio",
  "dia de pago": "dia_pago",
  "monto aproximado": "monto",
  notas: "notas",
};

const FRECUENCIA: Record<string, number> = { mensual: 1, bimestral: 2, trimestral: 3, cuatrimestral: 4, semestral: 6, anual: 12 };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const normalizar = (s: string) => sinAcentos(s).replace(/\*/g, "").replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();

/** Valor de una celda como dato simple (resultado de fórmulas, texto de hipervínculos y texto enriquecido). */
function valor(row: ExcelJS.Row, n?: number): unknown {
  if (!n) return null;
  const v = row.getCell(n).value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("result" in v) return (v as { result: unknown }).result;
    if ("richText" in v) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    if ("text" in v) return (v as { text: unknown }).text;
  }
  return v;
}

const texto = (v: unknown, max = 120) => {
  if (v === null || v === undefined) return null;
  const s = (v instanceof Date ? v.toISOString() : String(v)).trim().slice(0, max);
  return s || null;
};

const esSi = (v: unknown) => {
  if (v === true) return true;
  const s = sinAcentos(String(v ?? ""));
  return s.startsWith("s") || s === "x" || s === "1";
};

/** Hora «HH:MM» de una celda: fecha de Excel, fracción del día o texto como 7:00 / 19:30. */
function aHora(v: unknown): string | null | "mal" {
  if (v === null || v === undefined || v === "") return null;
  let min: number | null = null;
  if (v instanceof Date) min = v.getUTCHours() * 60 + v.getUTCMinutes();
  else if (typeof v === "number") min = Math.round((v % 1) * 24 * 60);
  else {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i.exec(String(v).trim());
    if (!m) return "mal";
    let h = Number(m[1]);
    const pm = m[3] && /^p/i.test(m[3]);
    if (m[3] && h === 12) h = 0;
    if (pm) h += 12;
    min = h * 60 + Number(m[2] ?? 0);
  }
  if (min === null || min < 0 || min >= 24 * 60) return "mal";
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Mes «AAAA-MM» de una celda: fecha, 2026-12, 12/2026 o «dic 2026». */
function aMes(v: unknown): string | null | "mal" {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 7);
  const s = sinAcentos(String(v));
  let m = /^(\d{4})-(\d{1,2})/.exec(s);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2].padStart(2, "0")}` : "mal";
  m = /^(\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${m[1].padStart(2, "0")}` : "mal";
  m = /^([a-z]{3})[a-z]*\.?\s*(?:de\s*)?(\d{4})$/.exec(s);
  if (m && MESES.includes(m[1])) return `${m[2]}-${String(MESES.indexOf(m[1]) + 1).padStart(2, "0")}`;
  return "mal";
}

const numero = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(/[$,\s]/g, "")));

/**
 * Lee la plantilla de proveedores de Condomia (.xlsx): busca la hoja cuyo encabezado tenga «Nombre del contacto»
 * y devuelve una entrada por fila con datos. Las filas con datos inválidos se reportan en `problemas` y no se devuelven.
 */
export async function leerProveedores(buffer: Buffer): Promise<LecturaProveedores> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { filas: [], problemas: [], avisos: [], error: "No se pudo leer el archivo. Usa la plantilla en formato .xlsx." };
  }

  let hoja: ExcelJS.Worksheet | undefined;
  let filaEnc = 0;
  let cols: Record<string, number> = {};
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= 5 && !hoja; r++) {
      const mapa: Record<string, number> = {};
      ws.getRow(r).eachCell((c, n) => {
        const campo = COLUMNAS[normalizar(String(c.value ?? ""))];
        if (campo && !mapa[campo]) mapa[campo] = n;
      });
      if (mapa.nombre && (mapa.servicio || mapa.empresa)) {
        hoja = ws;
        filaEnc = r;
        cols = mapa;
      }
    }
    if (hoja) break;
  }
  if (!hoja) return { filas: [], problemas: [], avisos: [], error: "No encontré la columna «Nombre del contacto». Usa la plantilla de proveedores de Condomia." };

  const filas: ProveedorImportado[] = [];
  const problemas: string[] = [];
  const avisos: string[] = [];
  const hayDias = [0, 1, 2, 3, 4, 5, 6].some((d) => cols[`dia_${d}`]);

  hoja.eachRow((row, n) => {
    if (n <= filaEnc) return;
    const nombre = texto(valor(row, cols.nombre));
    const empresa = texto(valor(row, cols.empresa));
    if (!nombre && !empresa) return; // fila vacía
    const mal = (motivo: string) => problemas.push(`fila ${n}: ${motivo}`);
    if (!nombre || nombre.length < 3) return mal("falta el nombre del contacto (si es empresa, escribe «Empresa»)");

    const desde = aHora(valor(row, cols.hora_desde));
    const hasta = aHora(valor(row, cols.hora_hasta));
    if (desde === "mal" || hasta === "mal") return mal("la hora no se entiende (usa 07:00 o 19:30)");
    if (desde && hasta && desde >= hasta) return mal("la hora de salida debe ser después de la de entrada");

    const rfc = (texto(valor(row, cols.rfc), 20) ?? "").toUpperCase().replace(/[\s-]/g, "");
    if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) return mal(`el RFC «${rfc}» no tiene el formato correcto`);
    const clabe = (texto(valor(row, cols.clabe), 30) ?? "").replace(/\D/g, "");
    if (clabe && !clabeValida(clabe)) return mal("la CLABE no es válida (deben ser 18 dígitos; revísala con la carátula)");

    const dias = hayDias ? [0, 1, 2, 3, 4, 5, 6].filter((d) => esSi(valor(row, cols[`dia_${d}`]))) : [];
    const unidadesTxt = texto(valor(row, cols.unidades), 300);

    // Pago programado: se usa solo si vienen los cuatro datos; si falta alguno, el proveedor se importa sin él.
    const frecTxt = texto(valor(row, cols.frecuencia));
    const mes = aMes(valor(row, cols.mes_inicio));
    const diaPago = numero(valor(row, cols.dia_pago));
    const monto = numero(valor(row, cols.monto));
    let pago: ProveedorImportado["pago"] = null;
    if (frecTxt || mes || diaPago !== null || monto !== null) {
      const cada = FRECUENCIA[sinAcentos(frecTxt ?? "")];
      const falta = !cada
        ? "la frecuencia (mensual, bimestral…)"
        : !mes || mes === "mal"
          ? "el primer mes de pago (como 2026-12)"
          : !(diaPago && Number.isInteger(diaPago) && diaPago >= 1 && diaPago <= 31)
            ? "el día de pago (1 a 31)"
            : !(monto && monto > 0)
              ? "el monto aproximado"
              : null;
      if (falta) avisos.push(`fila ${n} (${empresa || nombre}): sin pago programado, falta ${falta}`);
      else pago = { cada, inicio: mes as string, dia: diaPago as number, monto: Math.round((monto as number) * 100) / 100 };
    }

    filas.push({
      fila: n,
      nombre,
      empresa,
      servicio: texto(valor(row, cols.servicio)),
      telefono: texto(valor(row, cols.telefono), 30),
      identificacion: texto(valor(row, cols.identificacion), 60),
      unidades: unidadesTxt ? [...new Set(unidadesTxt.split(/[,;\s]+/).filter(Boolean))].slice(0, 60) : null,
      dias: dias.length ? dias : null,
      hora_desde: desde,
      hora_hasta: hasta,
      notas: texto(valor(row, cols.notas), 300),
      fiscales: {
        razon_social: texto(valor(row, cols.razon_social), 160),
        rfc: rfc || null,
        banco: texto(valor(row, cols.banco), 80),
        titular: texto(valor(row, cols.titular), 160),
        clabe: clabe || null,
        cuenta: texto(valor(row, cols.cuenta), 30),
      },
      pago,
    });
  });
  return { filas, problemas, avisos };
}

/** Llave para reconocer a un proveedor ya dado de alta: nombre del contacto + empresa, sin acentos. */
export const llaveProveedor = (nombre: string, empresa: string | null) => `${sinAcentos(nombre)}|${sinAcentos(empresa ?? "")}`;
