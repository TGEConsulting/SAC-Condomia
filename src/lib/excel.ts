import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cargarEstadoFinanciero,
  cargarMorosidad,
  cargarPresupuesto,
  ultimoMesCerrado,
  MESES,
  type Fila,
} from "@/lib/finanzas";

const AZUL = "FF132C4B";
const GRIS = "FFE1E3E8";
const NUM = '#,##0.00;[Red]-#,##0.00;"-"';

function encabezado(ws: ExcelJS.Worksheet, fila: number) {
  const r = ws.getRow(fila);
  r.font = { bold: true, color: { argb: "FFFFFFFF" } };
  r.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  r.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }));
}

function resaltar(ws: ExcelJS.Worksheet, fila: number) {
  const r = ws.getRow(fila);
  r.font = { bold: true };
  r.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIS } }));
}

/** Libro con las mismas hojas que el control financiero: estado mensual, base de gastos, morosidad, cuotas y presupuesto. */
export async function construirLibro(
  supabase: SupabaseClient,
  condominioId: string,
  condominio: string,
  anio: number,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  wb.created = new Date();

  const ef = await cargarEstadoFinanciero(supabase, condominioId, anio);

  // ---------- 1. Estado financiero ----------
  const h1 = wb.addWorksheet(`Estado financiero ${anio}`, { views: [{ state: "frozen", xSplit: 1, ySplit: 4 }] });
  h1.addRow([condominio.toUpperCase()]).font = { bold: true, size: 14 };
  h1.addRow(["ESTADO FINANCIERO"]).font = { bold: true };
  h1.addRow([`EJERCICIO ${anio}`]).font = { bold: true };
  h1.addRow(["CONCEPTO", ...MESES.map((m) => m.toUpperCase()), `TOTAL ${anio}`]);
  encabezado(h1, 4);

  const seccion = (titulo: string, filas: Fila[], subtotal: number[], etiqueta: string) => {
    h1.addRow([titulo]).font = { bold: true, color: { argb: AZUL } };
    filas.forEach((f) => h1.addRow([f.concepto, ...f.meses, f.total]));
    const r = h1.addRow([etiqueta, ...subtotal, subtotal.reduce((a, b) => a + b, 0)]);
    resaltar(h1, r.number);
    h1.addRow([]);
  };
  seccion("INGRESOS", ef.ingresos, ef.totalIngresos, "TOTAL INGRESOS");
  seccion("GASTOS FIJOS", ef.fijos, ef.subtotalFijos, "GASTOS FIJOS");
  seccion("GASTOS VARIABLES", ef.variables, ef.subtotalVariables, "GASTOS VARIABLES");
  seccion("OTROS EGRESOS", ef.otros, ef.subtotalOtros, "OTROS EGRESOS");
  resaltar(h1, h1.addRow(["TOTAL GASTOS", ...ef.totalGastos, ef.totalGastos.reduce((a, b) => a + b, 0)]).number);
  resaltar(h1, h1.addRow(["FLUJO", ...ef.flujo, ef.flujo.reduce((a, b) => a + b, 0)]).number);
  h1.addRow([]);
  h1.addRow(["RESUMEN"]).font = { bold: true, color: { argb: AZUL } };
  h1.addRow(["SALDO INICIAL", ...ef.saldoInicial, ef.saldoInicial[0]]);
  h1.addRow(["TOTAL INGRESOS", ...ef.totalIngresos, ef.totalIngresos.reduce((a, b) => a + b, 0)]);
  h1.addRow(["TOTAL EGRESOS", ...ef.totalGastos, ef.totalGastos.reduce((a, b) => a + b, 0)]);
  h1.addRow(["FLUJO", ...ef.flujo, ef.flujo.reduce((a, b) => a + b, 0)]);
  resaltar(h1, h1.addRow(["SALDO", ...ef.saldoFinal, ef.saldoFinal[11]]).number);
  h1.addRow([]);
  h1.addRow(["RESUMEN BANCARIO (saldo al cierre de cada mes)"]).font = { bold: true, color: { argb: AZUL } };
  ef.cuentas.forEach((c) => h1.addRow([c.concepto, ...c.meses, c.total]));
  resaltar(h1, h1.addRow(["Total", ...ef.saldoFinal, ef.saldoFinal[11]]).number);
  h1.getColumn(1).width = 38;
  for (let i = 2; i <= 14; i++) h1.getColumn(i).width = 14;
  h1.eachRow((r, n) => {
    if (n > 4) r.eachCell((c, col) => { if (col > 1) c.numFmt = NUM; });
  });

  // ---------- 2. Base de gastos ----------
  // Un gasto dividido en partidas aparece como un renglón por partida
  const [{ data: gastosData }, { data: cats }] = await Promise.all([
    supabase
      .from("gastos_desglose")
      .select("fecha, concepto, monto, estado, proveedor, referencia, pagado_en, categoria_id")
      .eq("condominio_id", condominioId)
      .gte("fecha", `${anio}-01-01`)
      .lte("fecha", `${anio}-12-31`)
      .order("fecha"),
    supabase.from("categorias_gasto").select("id, tipo, nombre").eq("condominio_id", condominioId),
  ]);
  const categoriaDe = new Map(((cats ?? []) as { id: string; tipo: string; nombre: string }[]).map((c) => [c.id, c]));
  const gastos = ((gastosData ?? []) as { categoria_id: string | null }[]).map((g) => ({
    ...g,
    categorias_gasto: g.categoria_id ? (categoriaDe.get(g.categoria_id) ?? null) : null,
  }));
  const h2 = wb.addWorksheet(`Gastos ${anio}`, { views: [{ state: "frozen", ySplit: 1 }] });
  h2.addRow(["Fecha", "Concepto", "Categoría", "Sub-categoría", "Monto", "Mes", "Año", "Estado", "Proveedor", "Referencia", "Pagado el"]);
  encabezado(h2, 1);
  ((gastos ?? []) as unknown as {
    fecha: string; concepto: string; monto: number; estado: string; proveedor: string | null; referencia: string | null;
    pagado_en: string | null; categorias_gasto: { tipo: string; nombre: string } | null;
  }[]).forEach((g) => {
    const tipo = g.categorias_gasto?.tipo;
    h2.addRow([
      new Date(`${g.fecha}T12:00:00`),
      g.concepto,
      tipo === "fijo" ? "GASTOS FIJOS" : tipo === "variable" ? "GASTOS VARIABLES" : "OTROS EGRESOS",
      g.categorias_gasto?.nombre ?? "Sin categoría",
      Number(g.monto),
      Number(g.fecha.slice(5, 7)),
      anio,
      g.estado,
      g.proveedor ?? "",
      g.referencia ?? "",
      g.pagado_en ? new Date(`${g.pagado_en}T12:00:00`) : "",
    ]);
  });
  h2.getColumn(1).numFmt = "dd/mm/yyyy";
  h2.getColumn(11).numFmt = "dd/mm/yyyy";
  h2.getColumn(5).numFmt = NUM;
  [12, 48, 20, 30, 14, 6, 8, 12, 24, 18, 12].forEach((w, i) => (h2.getColumn(i + 1).width = w));
  h2.autoFilter = { from: "A1", to: "K1" };

  // ---------- 3. Morosidad ----------
  const mor = await cargarMorosidad(supabase, condominioId, `${anio - 1}-01-01`);
  const h3 = wb.addWorksheet("Morosidad", { views: [{ state: "frozen", ySplit: 3 }] });
  h3.addRow([`${condominio.toUpperCase()} · Histórico de morosidad`]).font = { bold: true, size: 13 };
  h3.addRow([]);
  h3.addRow(["Mes", "Cuotas (sin recargos)", "Cuotas cobradas", "Cuotas pendientes de cobrar", "% de morosidad"]);
  encabezado(h3, 3);
  mor.forEach((m) => {
    const d = new Date(`${m.periodo}T12:00:00`);
    h3.addRow([m.etiqueta ?? `${MESES[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`, m.facturado, m.cobrado, m.pendiente, m.porcentaje / 100]);
  });
  const tf = mor.reduce((a, m) => a + m.facturado, 0);
  const tc = mor.reduce((a, m) => a + m.cobrado, 0);
  resaltar(h3, h3.addRow(["Total", tf, tc, tf - tc, tf ? (tf - tc) / tf : 0]).number);
  for (let r = 4; r <= h3.rowCount; r++) {
    [2, 3, 4].forEach((c) => (h3.getRow(r).getCell(c).numFmt = NUM));
    h3.getRow(r).getCell(5).numFmt = "0.0%";
  }
  [14, 26, 18, 28, 16].forEach((w, i) => (h3.getColumn(i + 1).width = w));

  // ---------- 3b. Morosidad por unidad ----------
  const { data: porUnidad } = await supabase.rpc("reporte_morosidad_unidades", { p_condominio: condominioId });
  const h3b = wb.addWorksheet("Morosidad por unidad", { views: [{ state: "frozen", ySplit: 3 }] });
  h3b.addRow([`${condominio.toUpperCase()} · Morosidad por unidad al ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}`]).font = { bold: true, size: 13 };
  h3b.addRow([]);
  h3b.addRow(["Unidad", "Propietario", "Cuotas abiertas", "Cuotas vencidas", "Saldo vencido", "Saldo total", "Recargos", "Días de atraso", "Último pago"]);
  encabezado(h3b, 3);
  const pu = (porUnidad ?? []) as { unidad: string; propietario: string | null; cuotas_abiertas: number; cuotas_vencidas: number; saldo_vencido: number; saldo_total: number; recargos: number; dias_max_atraso: number | null; ultimo_pago: string | null }[];
  pu.forEach((x) =>
    h3b.addRow([x.unidad, x.propietario ?? "", Number(x.cuotas_abiertas), Number(x.cuotas_vencidas), Number(x.saldo_vencido), Number(x.saldo_total), Number(x.recargos), x.dias_max_atraso ?? "", x.ultimo_pago ? new Date(`${x.ultimo_pago}T12:00:00`) : ""]),
  );
  if (pu.length) {
    resaltar(h3b, h3b.addRow(["Total", "", "", "", pu.reduce((s, x) => s + Number(x.saldo_vencido), 0), pu.reduce((s, x) => s + Number(x.saldo_total), 0), pu.reduce((s, x) => s + Number(x.recargos), 0), "", ""]).number);
  }
  [5, 6, 7].forEach((c) => (h3b.getColumn(c).numFmt = NUM));
  h3b.getColumn(9).numFmt = "dd/mm/yyyy";
  [10, 38, 16, 16, 16, 16, 14, 16, 14].forEach((w, i) => (h3b.getColumn(i + 1).width = w));

  // ---------- 3c. Morosidad detallada (como la lista de la mesa directiva) ----------
  const { data: detalle } = await supabase.rpc("reporte_morosidad_detalle", { p_condominio: condominioId });
  const h3c = wb.addWorksheet("Morosidad detallada", { views: [{ state: "frozen", ySplit: 1 }] });
  h3c.addRow(["Fecha", "Concepto", "Categoría", "Cargo", "Recargo", "Total"]);
  encabezado(h3c, 1);
  const det = (detalle ?? []) as { unidad: string; propietario: string | null; fecha: string; concepto: string; categoria: string; cargo: number; recargo: number; pagado: number; total: number }[];
  const porU = new Map<string, typeof det>();
  det.forEach((d) => porU.set(d.unidad, [...(porU.get(d.unidad) ?? []), d]));
  let granC = 0;
  let granR = 0;
  porU.forEach((filas, unidad) => {
    const t = h3c.addRow([`${unidad}  ${filas[0].propietario ?? ""}`]);
    t.font = { bold: true, color: { argb: AZUL } };
    let sc = 0;
    let sr = 0;
    filas.forEach((d) => {
      const cargo = Number(d.cargo) - Number(d.pagado);
      sc += cargo;
      sr += Number(d.recargo);
      h3c.addRow([new Date(`${d.fecha}T12:00:00`), d.concepto, d.categoria, cargo, Number(d.recargo), cargo + Number(d.recargo)]);
    });
    granC += sc;
    granR += sr;
    resaltar(h3c, h3c.addRow(["TOTAL", "", "", sc, sr, sc + sr]).number);
    h3c.addRow([]);
  });
  if (porU.size) resaltar(h3c, h3c.addRow(["TOTAL GENERAL", "", "", granC, granR, granC + granR]).number);
  h3c.getColumn(1).numFmt = "dd/mm/yyyy";
  [4, 5, 6].forEach((c) => (h3c.getColumn(c).numFmt = NUM));
  [14, 38, 18, 14, 12, 14].forEach((w, i) => (h3c.getColumn(i + 1).width = w));

  // ---------- 4. Cuotas del año ----------
  const { data: cuotas } = await supabase
    .from("cuotas")
    .select("unidad, concepto, tipo, periodo, vence, monto, recargo, monto_pagado, estado")
    .eq("condominio_id", condominioId)
    .gte("vence", `${anio}-01-01`)
    .lte("vence", `${anio}-12-31`)
    .order("unidad")
    .order("vence");
  const h4 = wb.addWorksheet(`Cuotas ${anio}`, { views: [{ state: "frozen", ySplit: 1 }] });
  h4.addRow(["Unidad", "Concepto", "Tipo", "Periodo", "Vence", "Monto", "Recargo", "Pagado", "Saldo", "Estado"]);
  encabezado(h4, 1);
  ((cuotas ?? []) as { unidad: string; concepto: string; tipo: string; periodo: string | null; vence: string; monto: number; recargo: number; monto_pagado: number; estado: string }[]).forEach((c) => {
    const saldo = c.estado === "cancelada" ? 0 : Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
    h4.addRow([c.unidad, c.concepto, c.tipo, c.periodo ? c.periodo.slice(0, 7) : "", new Date(`${c.vence}T12:00:00`), Number(c.monto), Number(c.recargo), Number(c.monto_pagado), saldo, c.estado]);
  });
  h4.getColumn(5).numFmt = "dd/mm/yyyy";
  [6, 7, 8, 9].forEach((c) => (h4.getColumn(c).numFmt = NUM));
  [10, 34, 14, 10, 12, 14, 12, 14, 14, 12].forEach((w, i) => (h4.getColumn(i + 1).width = w));
  h4.autoFilter = { from: "A1", to: "J1" };

  // ---------- 5. Presupuesto contra real ----------
  const mesCerrado = ultimoMesCerrado(anio);
  const pres = mesCerrado > 0 ? await cargarPresupuesto(supabase, condominioId, anio, mesCerrado, ef) : [];
  const h5 = wb.addWorksheet(`Presupuesto ${anio}`);
  h5.addRow([mesCerrado > 0 ? `Presupuesto contra gasto real, enero a ${MESES[mesCerrado - 1].toLowerCase()} de ${anio}` : `Presupuesto ${anio}: aún no hay un mes terminado`]).font = { bold: true, size: 13 };
  h5.addRow([]);
  h5.addRow(["Categoría", "Tipo", "Presupuesto mensual", "Presupuesto acumulado", "Gasto real", "Diferencia", "% ejercido"]);
  encabezado(h5, 3);
  pres.forEach((p) => h5.addRow([p.categoria, p.tipo, p.mensual, p.presupuestoAcumulado, p.real, p.diferencia, p.porcentaje === null ? "" : p.porcentaje / 100]));
  [3, 4, 5, 6].forEach((c) => (h5.getColumn(c).numFmt = NUM));
  h5.getColumn(7).numFmt = "0.0%";
  [32, 12, 20, 22, 16, 16, 12].forEach((w, i) => (h5.getColumn(i + 1).width = w));

  return Buffer.from(await wb.xlsx.writeBuffer());
}
