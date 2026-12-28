import type ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cargarEstadoFinanciero,
  cargarMorosidad,
  cargarMoraUnidades,
  cargarPresupuesto,
  ultimoMesCerrado,
  MESES,
  MESES_LARGO,
  type Fila,
} from "@/lib/finanzas";
import { argb, COLOR, DINERO_CORTO, FUENTE, HojaDatos, letra, LibroMarca, mayuscula, MILES, NUM, fechaCelda, pintar, Tablero, type Columna } from "@/lib/excel-marca";
import type { Marca } from "@/lib/logo";

const TIPO_CUOTA: Record<string, string> = { ordinaria: "Cuota ordinaria", extraordinaria: "Cuota extraordinaria", fondo_reserva: "Fondo de reserva", otro: "Otro" };
const TIPO_GASTO: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables" };
const suma = (m: number[]) => m.reduce((a, b) => a + b, 0);
const pct = (parte: number, total: number) => (total > 0 ? parte / total : 0);

/** Libro del año: tablero con gráficas, estado financiero, gastos, presupuesto, morosidad y cuotas. */
export async function construirLibro(supabase: SupabaseClient, condominioId: string, marca: Marca, anio: number): Promise<Buffer> {
  const mesCerrado = ultimoMesCerrado(anio);
  const [ef, mor, mora, { data: gastosData }, { data: cats }, { data: cuotas }] = await Promise.all([
    cargarEstadoFinanciero(supabase, condominioId, anio),
    cargarMorosidad(supabase, condominioId, `${anio - 1}-01-01`),
    cargarMoraUnidades(supabase, condominioId),
    // Un gasto dividido en partidas aparece como un renglón por partida
    supabase
      .from("gastos_desglose")
      .select("fecha, concepto, monto, estado, proveedor, referencia, pagado_en, categoria_id")
      .eq("condominio_id", condominioId)
      .gte("fecha", `${anio}-01-01`)
      .lte("fecha", `${anio}-12-31`)
      .order("fecha"),
    supabase.from("categorias_gasto").select("id, tipo, nombre").eq("condominio_id", condominioId),
    supabase
      .from("cuotas")
      .select("unidad, concepto, tipo, periodo, vence, monto, recargo, monto_pagado, estado")
      .eq("condominio_id", condominioId)
      .gte("vence", `${anio}-01-01`)
      .lte("vence", `${anio}-12-31`)
      .order("unidad")
      .order("vence"),
  ]);
  const pres = mesCerrado > 0 ? await cargarPresupuesto(supabase, condominioId, anio, mesCerrado, ef) : [];

  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const enCurso = Number(hoy.slice(0, 4)) === anio;
  // Meses con movimientos posibles: hasta el actual si es este año.
  const meses = enCurso ? Number(hoy.slice(5, 7)) : 12;
  const L = new LibroMarca(marca);

  // ---------- Tablero ----------
  const ingresos = suma(ef.totalIngresos);
  const gastosTotal = suma(ef.totalGastos);
  const saldo = ef.saldoFinal[meses - 1] ?? 0;
  const enMora = mora.unidades.reduce((s, x) => s + x.enMora, 0);
  const morAnio = mor.filter((m) => !m.etiqueta && m.periodo.startsWith(String(anio)) && m.periodo.slice(0, 7) < hoy.slice(0, 7));
  const facturado = morAnio.reduce((s, m) => s + m.facturado, 0);
  const cobrado = morAnio.reduce((s, m) => s + m.cobrado, 0);
  const presTotal = pres.reduce((s, p) => s + p.presupuestoAcumulado, 0);
  const realTotal = pres.reduce((s, p) => s + p.real, 0);
  const T = new Tablero(L, "Tablero", {
    titulo: `Tablero financiero ${anio}`,
    tarjetas: [
      { rotulo: "Saldo en bancos", valor: saldo, formato: DINERO_CORTO, nota: enCurso ? "a hoy" : `al cierre de ${anio}`, color: COLOR.marino },
      { rotulo: "Ingresos del año", valor: ingresos, formato: DINERO_CORTO, nota: "cuotas y otros ingresos", color: COLOR.azul },
      { rotulo: "Gastos del año", valor: gastosTotal, formato: DINERO_CORTO, nota: `resultado: ${ingresos >= gastosTotal ? "sobran" : "faltan"} $${Math.round(Math.abs(ingresos - gastosTotal)).toLocaleString("es-MX")}`, color: COLOR.naranja, alerta: gastosTotal > ingresos },
      { rotulo: "Cuotas cobradas", valor: pct(cobrado, facturado), formato: "0.0%", nota: "cuota ordinaria, meses terminados", color: COLOR.verde },
      { rotulo: "En mora hoy", valor: enMora, formato: DINERO_CORTO, nota: `${mora.unidades.length} unidades, con recargos`, color: COLOR.rojo, alerta: enMora > 0 },
      { rotulo: "Presupuesto ejercido", valor: pct(realTotal, presTotal), formato: "0.0%", nota: mesCerrado > 0 ? `enero a ${MESES_LARGO[mesCerrado - 1].toLowerCase()}` : "aún no termina un mes", color: COLOR.violeta, alerta: realTotal > presTotal && presTotal > 0 },
    ],
  });

  // ---------- Estado financiero ----------
  hojaEstado(L, ef, anio);

  // ---------- Gastos ----------
  const categoriaDe = new Map(((cats ?? []) as { id: string; tipo: string; nombre: string }[]).map((c) => [c.id, c]));
  type Gasto = { fecha: string; concepto: string; monto: number; estado: string; proveedor: string | null; referencia: string | null; pagado_en: string | null; categoria_id: string | null };
  const gastos = (gastosData ?? []) as Gasto[];
  L.hojaTabla(`Gastos ${anio}`, {
    titulo: `Gastos ${anio}`,
    color: COLOR.naranja,
    columnas: [
      { titulo: "Fecha", ancho: 12, tipo: "fecha" },
      { titulo: "Concepto", ancho: 46 },
      { titulo: "Tipo", ancho: 18 },
      { titulo: "Categoría", ancho: 28 },
      { titulo: "Monto", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Estado", ancho: 12, tipo: "estado" },
      { titulo: "Proveedor", ancho: 24 },
      { titulo: "Referencia", ancho: 18 },
      { titulo: "Pagado el", ancho: 12, tipo: "fecha" },
    ],
    filas: gastos.map((g) => {
      const c = g.categoria_id ? categoriaDe.get(g.categoria_id) : undefined;
      return [fechaCelda(g.fecha), g.concepto, TIPO_GASTO[c?.tipo ?? ""] ?? "Otros egresos", c?.nombre ?? "Sin categoría", Number(g.monto), mayuscula(g.estado), g.proveedor, g.referencia, fechaCelda(g.pagado_en)];
    }),
    total: ["Total", `${gastos.length} gastos`, null, null, gastos.reduce((s, g) => s + Number(g.monto), 0)],
    vacio: `Sin gastos en ${anio}.`,
  });

  // ---------- Presupuesto contra real ----------
  L.hojaTabla(`Presupuesto ${anio}`, {
    titulo: "Presupuesto contra gasto real",
    nota: mesCerrado > 0 ? `Enero a ${MESES_LARGO[mesCerrado - 1].toLowerCase()} de ${anio} (meses terminados)` : `${anio}: aún no hay un mes terminado`,
    color: COLOR.violeta,
    columnas: [
      { titulo: "Categoría", ancho: 34 },
      { titulo: "Tipo", ancho: 18 },
      { titulo: "Presupuesto mensual", ancho: 18, tipo: "dinero", suma: true },
      { titulo: "Presupuesto acumulado", ancho: 18, tipo: "dinero", suma: true },
      { titulo: "Gasto real", ancho: 16, tipo: "dinero", suma: true },
      { titulo: "Diferencia", ancho: 16, tipo: "dinero", suma: true },
      { titulo: "% ejercido", ancho: 12, tipo: "pct" },
    ],
    filas: pres.map((p) => [p.categoria, TIPO_GASTO[p.tipo] ?? "Otros egresos", p.mensual, p.presupuestoAcumulado, p.real, p.diferencia, p.porcentaje === null ? null : p.porcentaje / 100]),
    total: ["Total", null, pres.reduce((s, p) => s + p.mensual, 0), presTotal, realTotal, presTotal - realTotal, pct(realTotal, presTotal)],
    vacio: "Aún no hay presupuesto o meses terminados que comparar.",
  });

  // ---------- Morosidad por mes ----------
  const etiquetaPeriodo = (m: (typeof mor)[number]) => m.etiqueta ?? `${MESES[Number(m.periodo.slice(5, 7)) - 1]} ${m.periodo.slice(0, 4)}`;
  const tf = mor.reduce((a, m) => a + m.facturado, 0);
  const tc = mor.reduce((a, m) => a + m.cobrado, 0);
  L.hojaTabla("Morosidad", {
    titulo: "Morosidad por mes",
    nota: `Cuota ordinaria desde enero de ${anio - 1}, sin recargos`,
    color: COLOR.rojo,
    vertical: true,
    columnas: [
      { titulo: "Mes", ancho: 26 },
      { titulo: "Cuotas", ancho: 18, tipo: "dinero", suma: true },
      { titulo: "Cobradas", ancho: 18, tipo: "dinero", suma: true },
      { titulo: "Pendientes de cobrar", ancho: 20, tipo: "dinero", suma: true },
      { titulo: "% de morosidad", ancho: 16, tipo: "pct" },
    ],
    filas: mor.map((m) => [etiquetaPeriodo(m), m.facturado, m.cobrado, m.pendiente, m.porcentaje / 100]),
    total: ["Total", tf, tc, tf - tc, pct(tf - tc, tf)],
    vacio: "Aún no hay cuotas.",
  });

  // ---------- Morosidad por unidad (cantidades en mora: no pagado al terminar su mes) ----------
  const pu = mora.unidades;
  L.hojaTabla("Morosidad por unidad", {
    titulo: "Cantidades en mora por unidad",
    color: COLOR.rojo,
    fijas: 1,
    columnas: [
      { titulo: "Unidad", ancho: 10 },
      { titulo: "Propietario", ancho: 34 },
      { titulo: "Meses en mora", ancho: 11, tipo: "entero" },
      { titulo: "En mora desde", ancho: 13, tipo: "mes" },
      { titulo: "Cuota ordinaria", ancho: 15, tipo: "dinero", suma: true },
      { titulo: "Fondo de reserva", ancho: 15, tipo: "dinero", suma: true },
      { titulo: "Cuota extraordinaria", ancho: 15, tipo: "dinero", suma: true },
      { titulo: "Cantidad en mora", ancho: 16, tipo: "dinero", suma: true },
      { titulo: "Recargos (incluidos)", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Último pago", ancho: 13, tipo: "fecha" },
    ],
    filas: pu.map((x) => [x.unidad, x.propietario, x.meses, fechaCelda(`${x.desde}-01`), x.ordinaria, x.fondo, x.extraordinaria, x.enMora, x.recargos, fechaCelda(x.ultimoPago)]),
    total: ["Total", `${pu.length} unidades`, null, null, ...(["ordinaria", "fondo", "extraordinaria", "enMora", "recargos"] as const).map((k) => pu.reduce((s, x) => s + x[k], 0))],
    vacio: "Ninguna unidad está en mora.",
  });

  // ---------- Morosidad detallada: un renglón por cargo, para poder filtrar por unidad ----------
  L.hojaTabla("Morosidad detallada", {
    titulo: "Cargos en mora",
    nota: "Un renglón por cargo: filtra por unidad para ver su detalle",
    color: COLOR.rojo,
    fijas: 1,
    columnas: [
      { titulo: "Unidad", ancho: 10 },
      { titulo: "Propietario", ancho: 34 },
      { titulo: "Fecha", ancho: 12, tipo: "fecha" },
      { titulo: "Concepto", ancho: 38 },
      { titulo: "Tipo", ancho: 20 },
      { titulo: "Cargo", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Recargo", ancho: 12, tipo: "dinero", suma: true },
      { titulo: "Total", ancho: 14, tipo: "dinero", suma: true },
    ],
    filas: mora.cargos.map((d) => [d.unidad, d.propietario, fechaCelda(d.fecha), d.concepto, d.categoria === "Mantenimiento" ? "Cuota ordinaria" : d.categoria === "Extraordinaria" ? "Cuota extraordinaria" : d.categoria, d.cargo, d.recargo, d.cargo + d.recargo]),
    total: ["Total", `${mora.cargos.length} cargos`, null, null, null, mora.cargos.reduce((s, d) => s + d.cargo, 0), mora.cargos.reduce((s, d) => s + d.recargo, 0), mora.cargos.reduce((s, d) => s + d.cargo + d.recargo, 0)],
    vacio: "Sin cargos en mora.",
  });

  // ---------- Cuotas del año ----------
  const cs = ((cuotas ?? []) as { unidad: string; concepto: string; tipo: string; periodo: string | null; vence: string; monto: number; recargo: number; monto_pagado: number; estado: string }[]).map((c) => ({
    ...c,
    monto: Number(c.monto),
    recargo: Number(c.recargo),
    pagado: Number(c.monto_pagado),
    saldo: c.estado === "cancelada" ? 0 : Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado),
  }));
  L.hojaTabla(`Cuotas ${anio}`, {
    titulo: `Cuotas con vencimiento en ${anio}`,
    color: COLOR.azul,
    fijas: 1,
    columnas: [
      { titulo: "Unidad", ancho: 10 },
      { titulo: "Concepto", ancho: 38 },
      { titulo: "Tipo", ancho: 20 },
      { titulo: "Periodo", ancho: 12, tipo: "mes" },
      { titulo: "Vence", ancho: 12, tipo: "fecha" },
      { titulo: "Monto", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Recargo", ancho: 12, tipo: "dinero", suma: true },
      { titulo: "Pagado", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Saldo", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Estado", ancho: 12, tipo: "estado" },
    ],
    filas: cs.map((c) => [c.unidad, c.concepto, TIPO_CUOTA[c.tipo] ?? c.tipo, fechaCelda(c.periodo), fechaCelda(c.vence), c.monto, c.recargo, c.pagado, c.saldo, mayuscula(c.estado)]),
    total: ["Total", `${cs.length} cuotas`, null, null, null, ...(["monto", "recargo", "pagado", "saldo"] as const).map((k) => cs.reduce((s, c) => s + c[k], 0))],
    vacio: `Sin cuotas en ${anio}.`,
  });

  // ---------- Gráficas del tablero ----------
  const D = new HojaDatos(L);
  const dinero = (titulo: string): Columna => ({ titulo, ancho: 18, tipo: "dinero" });
  const mesesFilas = MESES.slice(0, meses);
  const dFlujo = D.agregar("Ingresos y gastos por mes", [{ titulo: "Mes", ancho: 44 }, dinero("Ingresos"), dinero("Gastos"), dinero("Saldo en bancos")], mesesFilas.map((m, i) => [m, ef.totalIngresos[i], ef.totalGastos[i], ef.saldoFinal[i]]));
  const porCategoria = [...ef.fijos, ...ef.variables, ...ef.otros].filter((f) => f.total > 0.005).sort((a, b) => b.total - a.total);
  const corte = porCategoria.length > 10 ? 9 : 10;
  const mayores = porCategoria.slice(0, corte);
  const resto = suma(porCategoria.slice(corte).map((f) => f.total));
  const dCat = D.agregar("Gastos por categoría", [{ titulo: "Categoría", ancho: 44 }, dinero("Gasto del año")], [...mayores.map((f): [string, number] => [f.concepto, f.total]), ...(resto > 0 ? [["Otras categorías", resto] as [string, number]] : [])]);
  const presGraf = pres.filter((p) => p.presupuestoAcumulado > 0 || p.real > 0).sort((a, b) => b.presupuestoAcumulado - a.presupuestoAcumulado).slice(0, 9);
  const dPres = D.agregar("Presupuesto contra gasto real", [{ titulo: "Categoría", ancho: 44 }, dinero("Presupuesto"), dinero("Gasto real")], presGraf.map((p) => [p.categoria, p.presupuestoAcumulado, p.real]));
  const morGraf = mor.filter((m) => !m.etiqueta && m.periodo.slice(0, 7) < hoy.slice(0, 7)).slice(-12);
  const dMor = D.agregar("Morosidad por mes (cuota ordinaria)", [{ titulo: "Mes", ancho: 44 }, { titulo: "% de morosidad", ancho: 18, tipo: "pct" }], morGraf.map((m) => [`${MESES[Number(m.periodo.slice(5, 7)) - 1]} ${m.periodo.slice(2, 4)}`, m.porcentaje / 100]));
  const dUni = D.agregar("Unidades con más adeudo", [{ titulo: "Unidad", ancho: 44 }, dinero("Cantidad en mora")], pu.slice(0, 10).map((x) => [`Unidad ${x.unidad}`, x.enMora]));

  const mil = { formato: '"$"#,##0', formatoEje: MILES };
  T.renglon(17, [
    { desde: 0, hasta: 4, tipo: "columnas", titulo: "Ingresos y gastos por mes", cat: dFlujo.col(1), series: [{ nombre: "Ingresos", ref: dFlujo.col(2), color: COLOR.azul }, { nombre: "Gastos", ref: dFlujo.col(3), color: COLOR.naranja }], ...mil, etiquetas: false },
    { desde: 4, hasta: 6, tipo: "lineas", titulo: "Saldo en bancos al cierre", cat: dFlujo.col(1), series: [{ nombre: "Saldo en bancos", ref: dFlujo.col(4), color: COLOR.marino }], ...mil },
  ]);
  T.renglon(19, [
    { desde: 0, hasta: 3, tipo: "barras", titulo: "En qué se gastó este año", cat: dCat.col(1), series: [{ nombre: "Gasto del año", ref: dCat.col(2), color: COLOR.naranja }], ...mil },
    ...(presGraf.length ? [{ desde: 3, hasta: 6, tipo: "barras" as const, titulo: "Presupuesto contra gasto real", cat: dPres.col(1), series: [{ nombre: "Presupuesto", ref: dPres.col(2), color: COLOR.neutro }, { nombre: "Gasto real", ref: dPres.col(3), color: COLOR.violeta }], ...mil, etiquetas: false }] : []),
  ]);
  T.renglon(16, [
    ...(morGraf.length ? [{ desde: 0, hasta: 3, tipo: "columnas" as const, titulo: "Morosidad por mes (cuota ordinaria)", cat: dMor.col(1), series: [{ nombre: "% de morosidad", ref: dMor.col(2), color: COLOR.rojo }], porcentaje: true }] : []),
    ...(pu.length ? [{ desde: 3, hasta: 6, tipo: "barras" as const, titulo: "Unidades con más adeudo", cat: dUni.col(1), series: [{ nombre: "Cantidad en mora", ref: dUni.col(2), color: COLOR.rojo }], ...mil }] : []),
  ]);
  T.cerrar("El detalle de cada gráfica está en las hojas siguientes. Este archivo contiene nombres y adeudos: es para la administración, no para compartirse con residentes.");

  return L.terminar();
}

/** Estado financiero del año, mes por mes, con sumas en fórmulas. */
function hojaEstado(L: LibroMarca, ef: Awaited<ReturnType<typeof cargarEstadoFinanciero>>, anio: number) {
  const ws = L.hoja(`Estado financiero ${anio}`, { color: COLOR.marino });
  ws.getColumn(1).width = 36;
  for (let i = 2; i <= 13; i++) ws.getColumn(i).width = 12.5;
  ws.getColumn(14).width = 15;
  L.encabezado(ws, "Estado financiero", `Ejercicio ${anio}`, 14);
  ["Concepto", ...MESES, `Total ${anio}`].forEach((t, i) => (ws.getCell(7, i + 1).value = t));
  L.filaEncabezado(ws, 7, 1, 14);
  for (let c = 2; c <= 14; c++) ws.getCell(7, c).alignment = { horizontal: "right", vertical: "middle" };
  let f = 8;

  const titulo = (texto: string) => {
    for (let c = 1; c <= 14; c++) ws.getCell(f, c).fill = pintar(COLOR.azulSuave);
    ws.getCell(f, 1).value = texto;
    ws.getCell(f, 1).font = { name: FUENTE, size: 10, bold: true, color: { argb: argb(COLOR.azul) } };
    ws.getRow(f).height = 18;
    f++;
  };
  /** `formula(columna)` arma la fórmula de cada mes; sin ella el dato va tal cual. El total del año suma los meses, salvo en saldos. */
  const fila = (concepto: string, m: number[], o: { formula?: (col: string) => string; saldo?: number; total?: boolean; fuerte?: boolean } = {}) => {
    ws.getCell(f, 1).value = concepto;
    m.forEach((v, i) => (ws.getCell(f, i + 2).value = o.formula ? { formula: o.formula(letra(i + 2)), result: v } : v));
    ws.getCell(f, 14).value = o.saldo !== undefined ? o.saldo : { formula: `SUM(B${f}:M${f})`, result: suma(m) };
    for (let c = 1; c <= 14; c++) {
      const x: ExcelJS.Cell = ws.getCell(f, c);
      x.font = { name: FUENTE, size: 10, bold: c === 14, color: { argb: argb(COLOR.marino) } };
      x.border = { bottom: { style: "thin", color: { argb: argb(COLOR.linea) } } };
      x.alignment = { vertical: "middle", horizontal: c === 1 ? "left" : "right", indent: c === 1 && !o.total ? 1 : 0 };
      if (c > 1) x.numFmt = NUM;
    }
    if (o.total) L.filaTotal(ws, f, 1, 14, o.fuerte);
    return f++;
  };
  const seccion = (nombre: string, filas: Fila[], subtotal: number[], etiqueta: string) => {
    titulo(nombre);
    const ini = f;
    filas.forEach((x) => fila(x.concepto, x.meses));
    const fin = f - 1;
    const r = fila(etiqueta, subtotal, { total: true, ...(fin >= ini ? { formula: (c: string) => `SUM(${c}${ini}:${c}${fin})` } : {}) });
    f++;
    return r;
  };

  const rIng = seccion("Ingresos", ef.ingresos, ef.totalIngresos, "Total de ingresos");
  const rFij = seccion("Gastos fijos", ef.fijos, ef.subtotalFijos, "Total de gastos fijos");
  const rVar = seccion("Gastos variables", ef.variables, ef.subtotalVariables, "Total de gastos variables");
  const rOtr = seccion("Otros egresos", ef.otros, ef.subtotalOtros, "Total de otros egresos");
  const rGas = fila("Total de gastos", ef.totalGastos, { total: true, formula: (c) => `${c}${rFij}+${c}${rVar}+${c}${rOtr}` });
  fila("Resultado (ingresos menos gastos)", ef.flujo, { total: true, fuerte: true, formula: (c) => `${c}${rIng}-${c}${rGas}` });
  f++;
  titulo("Saldo en bancos al cierre de cada mes");
  fila("Saldo inicial", ef.saldoInicial, { saldo: ef.saldoInicial[0] });
  const ini = f;
  ef.cuentas.forEach((c) => fila(c.concepto, c.meses, { saldo: c.total }));
  const fin = f - 1;
  fila("Saldo final", ef.saldoFinal, { total: true, fuerte: true, saldo: ef.saldoFinal[11], ...(fin >= ini ? { formula: (c: string) => `SUM(${c}${ini}:${c}${fin})` } : {}) });
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: 7, showGridLines: false }];
  ws.pageSetup.printTitlesRow = "7:7";
}
