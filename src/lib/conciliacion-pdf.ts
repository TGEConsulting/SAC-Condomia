import { createHash } from "node:crypto";
import type { Movimiento } from "@/lib/conciliacion";

const MES: Record<string, string> = { ENE: "01", FEB: "02", MAR: "03", ABR: "04", MAY: "05", JUN: "06", JUL: "07", AGO: "08", SEP: "09", OCT: "10", NOV: "11", DIC: "12" };
const MONTO = /^\d{1,3}(,\d{3})*\.\d{2}$/;
const num = (s: string) => Number(s.replace(/,/g, ""));
// Avisos que el banco imprime al final de la tabla; al encontrarlos termina la página
const FIN_TABLA = /Estimado Cliente|BBVA MEXICO, S\.A\./i;

type Item = { p: number; x: number; y: number; w: number; t: string };
type Linea = { y: number; items: Item[] };

async function leerItems(bytes: Uint8Array): Promise<Item[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Se carga el procesador de PDF a mano: así queda incluido en el despliegue y no se busca por ruta en el servidor
  // @ts-expect-error el módulo del procesador no trae tipos
  const worker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  (globalThis as unknown as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
  const doc = await getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  const items: Item[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pag = await doc.getPage(n);
    const tc = await pag.getTextContent();
    const alto = pag.view[3];
    for (const it of tc.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      items.push({ p: n, x: Math.round(it.transform[4]), y: Math.round(alto - it.transform[5]), w: Math.round(it.width), t: it.str });
    }
  }
  return items;
}

function lineasDe(items: Item[], pagina: number): Linea[] {
  const lineas: Linea[] = [];
  for (const it of items.filter((i) => i.p === pagina).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = lineas.find((x) => Math.abs(x.y - it.y) <= 2);
    if (l) l.items.push(it);
    else lineas.push({ y: it.y, items: [it] });
  }
  for (const l of lineas) l.items.sort((a, b) => a.x - b.x);
  return lineas;
}

/**
 * Lee el estado de cuenta en PDF de BBVA (Maestra PYME): tabla «Detalle de Movimientos Realizados» con
 * FECHA OPER/LIQ, COD., DESCRIPCIÓN, REFERENCIA, CARGOS, ABONOS y SALDO. Cargos y abonos se distinguen por la
 * columna en que está impreso el importe. Valida el número de depósitos y retiros contra el resumen del propio PDF.
 */
export async function leerEstadoBancarioPdf(bytes: Uint8Array): Promise<{ movimientos: Movimiento[]; error?: string; aviso?: string }> {
  const items = await leerItems(bytes);
  const todo = items.map((i) => i.t).join(" ");
  if (!/BBVA/i.test(todo) || !/Detalle de Movimientos/i.test(todo)) {
    return { movimientos: [], error: "Este PDF no tiene el formato del estado de cuenta BBVA (Detalle de Movimientos Realizados). Si es de otro banco, avísame para agregarlo; mientras tanto puedes cargar el CSV o Excel del banco." };
  }
  const per = /DEL\s+\d{2}\/(\d{2})\/(\d{4})\s+AL\s+\d{2}\/\d{2}\/\d{4}/.exec(todo);
  if (!per) return { movimientos: [], error: "No encontré el periodo del estado de cuenta en el PDF." };
  const anio = Number(per[2]);
  const mesInicial = Number(per[1]);

  type Crudo = { fecha: string; cod: string; desc: string; lineas: string[]; cargo: number; abono: number };
  const crudos: Crudo[] = [];
  let actual: Crudo | null = null;
  const paginas = [...new Set(items.map((i) => i.p))].sort((a, b) => a - b);
  for (const p of paginas) {
    let enTabla = false;
    for (const l of lineasDe(items, p)) {
      const texto = l.items.map((i) => i.t).join(" ");
      if (/FECHA/.test(texto) && /SALDO/.test(texto)) {
        enTabla = true;
        continue;
      }
      if (!enTabla) continue;
      if (FIN_TABLA.test(texto)) break;
      const sinImportes = l.items.filter((i) => !MONTO.test(i.t)).map((i) => i.t).join(" ").replace(/\s+/g, " ").trim();
      const m = /^(\d{2})\/([A-Z]{3})\s+\d{2}\/[A-Z]{3}\s+(\S+)\s*(.*)$/.exec(sinImportes);
      if (m && MES[m[2]]) {
        const mes = MES[m[2]];
        // Un estado que cruza de año (diciembre → enero) lleva las operaciones de enero en el año siguiente
        const a = Number(mes) < mesInicial ? anio + 1 : anio;
        actual = { fecha: `${a}-${mes}-${m[1]}`, cod: m[3], desc: m[4], lineas: [], cargo: 0, abono: 0 };
        crudos.push(actual);
        for (const i of l.items) {
          if (!MONTO.test(i.t)) continue;
          const derecha = i.x + i.w;
          if (derecha < 425) actual.cargo = num(i.t);
          else if (derecha < 485) actual.abono = num(i.t);
        }
      } else if (actual && sinImportes && !/^(OPER|FECHA)/.test(sinImportes)) {
        actual.lineas.push(sinImportes);
      }
    }
  }

  const reales = crudos.filter((c) => c.abono > 0 || c.cargo > 0);
  if (!reales.length) return { movimientos: [], error: "No encontré movimientos en el PDF." };
  const abonos = reales.filter((c) => c.abono > 0);
  const cargos = reales.filter((c) => c.cargo > 0);

  // Control: el resumen del PDF trae el número de depósitos y de retiros
  const cuenta = (etiqueta: RegExp) => {
    const linea = paginas.flatMap((p) => lineasDe(items, p)).find((l) => etiqueta.test(l.items.map((i) => i.t).join(" ")));
    const n = linea?.items.find((i) => /^\d{1,4}$/.test(i.t) && i.x > 300);
    return n ? Number(n.t) : null;
  };
  const esperadoAbonos = cuenta(/Abonos\s*\(\+\)/);
  const esperadoCargos = cuenta(/Cargos\s*\(-\)/);
  const problemas: string[] = [];
  if (esperadoAbonos !== null && esperadoAbonos !== abonos.length) problemas.push(`el PDF indica ${esperadoAbonos} depósitos y leí ${abonos.length}`);
  if (esperadoCargos !== null && esperadoCargos !== cargos.length) problemas.push(`el PDF indica ${esperadoCargos} retiros y leí ${cargos.length}`);
  if (problemas.length) return { movimientos: [], error: `No cargué nada porque la lectura no cuadra con el resumen del PDF: ${problemas.join("; ")}.` };

  const vistos = new Map<string, number>();
  const movimientos: Movimiento[] = reales.map((c) => {
    const monto = Math.round((c.abono - c.cargo) * 100) / 100;
    const referencia = /Ref\.\s*(\d+)/.exec(c.lineas.join(" "))?.[1] ?? "";
    const descripcion = [c.desc, ...c.lineas.filter((x) => !/^[\d]{10,}$|^\d{4,}[A-Z0-9]{10,}$/.test(x))].join(" · ").replace(/\s+/g, " ").replace(/(\s·)+\s*$/, "").trim().slice(0, 200);
    const base = `${c.fecha}|${monto}|${descripcion}|${referencia}|`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { fecha: c.fecha, descripcion, referencia, monto, saldo: null, huella: createHash("sha1").update(`${base}|${n}`).digest("hex") };
  });
  const totalAbonos = abonos.reduce((s, c) => s + c.abono, 0);
  const totalCargos = cargos.reduce((s, c) => s + c.cargo, 0);
  const mxn = (v: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(v);
  return { movimientos, aviso: `PDF BBVA: ${abonos.length} depósitos (${mxn(totalAbonos)}) y ${cargos.length} retiros (${mxn(totalCargos)}). Compara con el resumen del estado de cuenta.` };
}
