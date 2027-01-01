import { COLOR, DINERO_CORTO, fechaCelda, HojaDatos, LibroMarca, MILES, Tablero, type Columna } from "@/lib/excel-marca";
import { etiquetaDe } from "@/lib/convenios";
import { nombreMesLargo } from "@/lib/informe-residentes";
import type { Marca } from "@/lib/logo";
import type { Recuperacion, RecuperacionAnual } from "@/lib/recuperacion-cartera";

const METODO: Record<string, string> = { efectivo: "Efectivo", transferencia: "Transferencia", cheque: "Cheque", tarjeta: "Tarjeta", en_linea: "En línea", otro: "Otro" };

/** Tope redondo para que el eje empiece en cero: sin él, Excel lo recorta y exagera la diferencia entre meses. */
const tope = (montos: number[]) => {
  const mayor = Math.max(...montos, 1) * 1.1;
  const paso = 10 ** Math.floor(Math.log10(mayor));
  return Math.ceil((mayor / paso) * 2) * (paso / 2);
};

type PorTipo = Pick<Recuperacion, "antiguedad" | "antiguedadPorTipo" | "cierre">;
const TONO_TIPO: Record<string, string> = { "Cuota ordinaria": COLOR.rojo, "Fondo de reserva": COLOR.naranja, "Cuota extraordinaria": COLOR.violeta, "Otros cargos": COLOR.neutro };
const montoDe = (t: Recuperacion["antiguedadPorTipo"][number], rango: string) => t.rangos.find((x) => x.nombre === rango)?.monto ?? 0;

/** Antigüedad del adeudo con una columna por tipo de cuota. */
function hojaAntiguedad(L: LibroMarca, r: PorTipo, nota: string) {
  L.hojaTabla("Antigüedad", {
    titulo: "Antigüedad del adeudo por tipo de cuota",
    nota,
    color: COLOR.rojo,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Meses vencida", ancho: 20 }, ...r.antiguedadPorTipo.map((t): Columna => ({ titulo: t.nombre, ancho: 20, tipo: "dinero", suma: true })), { titulo: "Total", ancho: 18, tipo: "dinero", suma: true }, { titulo: "Casas", ancho: 10, tipo: "entero" }],
    filas: r.antiguedad.map((a) => [a.nombre, ...r.antiguedadPorTipo.map((t) => montoDe(t, a.nombre)), a.monto, a.casas]),
    total: ["Total", ...r.antiguedadPorTipo.map((t) => t.total), r.cierre, null],
    vacio: "Sin adeudos vencidos.",
  });
}

/** Gráfica de la antigüedad con una serie por tipo de cuota. */
function graficaAntiguedad(D: HojaDatos, r: PorTipo) {
  const d = D.agregar("Antigüedad del adeudo", [{ titulo: "Antigüedad", ancho: 44 }, ...r.antiguedadPorTipo.map((t) => ({ titulo: t.nombre, ancho: 18, tipo: "dinero" as const }))], r.antiguedad.map((a) => [a.nombre, ...r.antiguedadPorTipo.map((t) => montoDe(t, a.nombre) || null)]));
  return { tipo: "barras" as const, titulo: "Antigüedad del adeudo por tipo de cuota", cat: d.col(1), series: r.antiguedadPorTipo.map((t, k) => ({ nombre: t.nombre, ref: d.col(k + 2), color: TONO_TIPO[t.nombre] ?? COLOR.neutro })), formato: '"$"#,##0', formatoEje: MILES };
}

/** Recuperación de cartera de un mes en Excel, con el detalle por casa y por recibo. Lleva nombres: es para la administración y el contador. */
export async function libroCartera(r: Recuperacion, marca: Marca): Promise<Buffer> {
  const periodo = nombreMesLargo(r.mes);
  const nota = `Al ${r.corte.split("-").reverse().join("/")}${r.enCurso ? ", mes en curso: cifras parciales" : ""}`;
  const casas = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;
  const cierre = r.enCurso ? "Vencido hoy" : "Vencido al cierre";
  const alCorriente = r.casas.filter((c) => c.situacion === "Al corriente").length;
  const L = new LibroMarca(marca);
  const T = new Tablero(L, "Cartera", {
    titulo: `Recuperación de cartera · ${periodo}`,
    nota,
    tarjetas: [
      { rotulo: "Vencido al inicio", valor: r.inicio, formato: DINERO_CORTO, nota: casas(r.casasInicio), color: COLOR.marino },
      { rotulo: "Recuperado", valor: r.recuperado, formato: DINERO_CORTO, nota: "de meses anteriores", color: COLOR.verde },
      { rotulo: "% recuperado", valor: r.porcentaje === null ? "Sin adeudo" : r.porcentaje / 100, formato: "0.0%", nota: "de lo vencido al inicio", color: COLOR.verde },
      r.enCurso
        ? { rotulo: "Falta cobrar del mes", valor: r.porVencer, formato: DINERO_CORTO, nota: "vence al terminar el mes", color: COLOR.naranja }
        : { rotulo: "Vencido nuevo", valor: r.nuevo, formato: DINERO_CORTO, nota: "sin pagar a tiempo", color: COLOR.naranja },
      { rotulo: cierre, valor: r.cierre, formato: DINERO_CORTO, nota: casas(r.casasCierre), color: COLOR.rojo, alerta: r.cierre > r.inicio },
      { rotulo: "Al corriente", valor: alCorriente, nota: "casas que pagaron todo", color: COLOR.azul },
    ],
  });

  const dinero = (titulo: string, suma = true): Columna => ({ titulo, ancho: 17, tipo: "dinero", suma });
  L.hojaTabla("Movimiento", {
    titulo: `Cómo se movió la cartera en ${periodo}`,
    nota,
    color: COLOR.marino,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Concepto", ancho: 58 }, dinero("Monto", false)],
    filas: [
      ["Cartera vencida al iniciar el mes", r.inicio],
      ["+ Cuotas que terminaron su mes sin pagarse", r.nuevo],
      ["− Recuperado en el mes", -r.recuperado],
      ["− Marcado como pagado sin recibo", -r.sinRecibo],
      ["− Cuotas canceladas", -r.canceladas],
      ["− Resto del fondo de reserva que aún no vence", -r.porPlazo],
      [`= ${cierre}`, r.cierre],
      [null, null],
      ["Cobrado de adeudos de meses anteriores", r.cobrado.vencido],
      ["Cobrado de cuotas del mes, a tiempo", r.cobrado.delMes],
      ["Cobrado por adelantado", r.cobrado.antes],
      ["Total cobrado de cuotas", r.cobrado.total],
      ["De lo recuperado, sin ingreso nuevo (saldo a favor o depósito ya registrado)", r.sinIngreso],
      [null, null],
      ...r.tipos.flatMap((t) => [[`${t.nombre}: recuperado`, t.recuperado], [`${t.nombre}: ${cierre.toLowerCase()}`, t.cierre]]),
    ],
  });
  L.hojaTabla("Por casa", {
    titulo: "Movimiento por casa",
    nota: `${nota}. Contiene nombres y adeudos: es para la administración`,
    color: COLOR.rojo,
    columnas: [{ titulo: "Casa", ancho: 10 }, { titulo: "Propietario", ancho: 32 }, dinero("Al inicio"), dinero("Recuperado"), dinero("Vencido nuevo"), dinero(cierre), { titulo: "Meses", ancho: 10, tipo: "entero" }, { titulo: "Debe desde", ancho: 14, tipo: "mes" }, { titulo: "Situación", ancho: 18, tipo: "estado" }, { titulo: "Convenio hoy", ancho: 16, tipo: "estado" }],
    filas: r.casas.map((c) => [c.unidad, c.propietario, c.inicio, c.recuperado, c.nuevo, c.cierre, c.meses || null, c.desde ? fechaCelda(`${c.desde}-01`) : null, c.situacion, c.convenio ? "Con convenio" : null]),
    total: ["Total", casas(r.casas.length), r.inicio, r.recuperado, r.nuevo, r.cierre, null, null, null, null],
    vacio: "Sin cartera vencida en el mes.",
  });
  L.hojaTabla("Pagos recuperados", {
    titulo: `Pagos de ${periodo} a cuotas ya vencidas`,
    nota,
    color: COLOR.verde,
    columnas: [{ titulo: "Fecha", ancho: 13, tipo: "fecha" }, { titulo: "Recibo", ancho: 16 }, { titulo: "Casa", ancho: 10 }, { titulo: "Cuota", ancho: 36 }, { titulo: "Tipo", ancho: 20 }, { titulo: "Meses de atraso", ancho: 16, tipo: "entero" }, { titulo: "Forma de pago", ancho: 18 }, { titulo: "Ingreso nuevo", ancho: 15 }, dinero("Recuperado")],
    filas: r.pagos.map((p) => [fechaCelda(p.fecha), p.folio, p.unidad, p.concepto, p.tipo, p.atraso, METODO[p.metodo] ?? p.metodo, p.sinIngreso ? "No" : "Sí", p.monto]),
    total: ["Total", `${r.pagos.length} pagos`, null, null, null, null, null, null, r.recuperado],
    vacio: "No hubo pagos de adeudos anteriores.",
  });
  hojaAntiguedad(L, r, nota);
  if (r.convenios.registrados?.length)
    L.hojaTabla("Convenios", {
      titulo: "Convenios de pago",
      nota: `Situación al ${r.hoy.split("-").reverse().join("/")}`,
      color: COLOR.violeta,
      columnas: [{ titulo: "Casa", ancho: 10 }, { titulo: "Situación", ancho: 24, tipo: "estado" }, dinero("Acordado"), dinero("Pagado"), dinero("Falta"), dinero("Atraso"), { titulo: "Pagos hechos", ancho: 14, tipo: "entero" }, { titulo: "Pagos acordados", ancho: 16, tipo: "entero" }, { titulo: "Siguiente pago", ancho: 16, tipo: "fecha" }],
      filas: r.convenios.registrados.map((c) => [c.unidad, etiquetaDe(c).texto, c.adeudo, c.avance, c.falta, c.estado === "autorizado" ? c.atraso : 0, c.pagos_hechos, c.num_pagos, c.estado === "autorizado" ? fechaCelda(c.pagos?.find((p) => !p.pagado)?.vence) : null]),
    });
  L.hojaTabla("Por mes", {
    titulo: "Evolución de la cartera",
    nota: r.evolucion.length < 6 ? `Hay datos desde ${nombreMesLargo(r.primero)}, el primer mes completo en Condomia` : "Últimos seis meses",
    color: COLOR.azul,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Mes", ancho: 14, tipo: "mes" }, dinero("Al inicio", false), dinero("Vencido nuevo", false), dinero("Recuperado", false), { titulo: "% recuperado", ancho: 15, tipo: "pct" }, dinero("Al cierre", false), { titulo: "Casas", ancho: 10, tipo: "entero" }],
    filas: r.evolucion.map((m) => [fechaCelda(`${m.clave}-01`), m.inicio, m.nuevo, m.recuperado, m.porcentaje === null ? null : m.porcentaje / 100, m.cierre, m.casas]),
  });
  L.hojaTabla("Criterio", {
    titulo: "Qué criterio usa este reporte",
    color: COLOR.neutro,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Dato", ancho: 26 }, { titulo: "Cómo se calcula", ancho: 90 }],
    filas: [
      ["Vencido", "Toda cuota que no se pagó completa al terminar su mes de pago. Cuenta desde el primer mes, aunque el reglamento llame moroso a quien debe más."],
      ["Dos o más cuotas", `${casas(r.casasDosOMas)} ${r.casasDosOMas === 1 ? "debe" : "deben"} dos o más cuotas ordinarias, o una extraordinaria.`],
      ["Recuperado", "Pagos del mes a cuotas que ya estaban vencidas al empezarlo. El pago de la cuota del propio mes va aparte."],
      ["Recargos", "Se cuentan junto con su cuota desde que venció, porque Condomia no guarda el día en que se aplicaron."],
      ["Convenios", `${casas(r.convenios.casas)} con convenio de pago hoy; ${r.convenios.abonaron} con abonos en el mes.${r.convenios.registrados === null ? " El plan de pagos de cada convenio lo ve la administración." : r.convenios.sinPlan ? ` ${casas(r.convenios.sinPlan)} con solo la marca anterior, sin plazos ni montos: no se puede medir si cumplen.` : ""}`],
      ["Correcciones", "Si un pago o una cuota de un mes pasado se corrige después, el reporte se recalcula."],
    ],
  });

  const D = new HojaDatos(L);
  const col = (titulo: string) => ({ titulo, ancho: 18, tipo: "dinero" as const });
  const dMes = D.agregar("Evolución por mes", [{ titulo: "Mes", ancho: 44 }, col("Recuperado"), col("Vencido nuevo"), col("Al cierre")], r.evolucion.map((m) => [m.mes, m.recuperado, m.nuevo, m.cierre]));
  const mayores = r.casas.filter((c) => c.cierre > 0).sort((a, b) => b.cierre - a.cierre).slice(0, 10);
  const pesos = '"$"#,##0';
  T.renglon(17, [
    { desde: 0, hasta: 3, tipo: "columnas", titulo: "Recuperado y vencido nuevo por mes", cat: dMes.col(1), series: [{ nombre: "Recuperado", ref: dMes.col(2), color: COLOR.verde }, { nombre: "Vencido nuevo", ref: dMes.col(3), color: COLOR.naranja }], formato: pesos, formatoEje: MILES, etiquetas: false },
    { desde: 3, hasta: 6, tipo: "columnas", titulo: "Cartera vencida al cierre de cada mes", cat: dMes.col(1), series: [{ nombre: "Vencido", ref: dMes.col(4), color: COLOR.marino }], formato: pesos, formatoEje: MILES, maximo: tope(r.evolucion.map((m) => m.cierre)) },
  ]);
  if (mayores.length) {
    const dCasas = D.agregar("Casas con más adeudo", [{ titulo: "Casa", ancho: 44 }, col("Vencido")], mayores.map((c) => [`Casa ${c.unidad}`, c.cierre]));
    T.renglon(17, [
      { desde: 0, hasta: 3, ...graficaAntiguedad(D, r) },
      { desde: 3, hasta: 6, tipo: "barras", titulo: "Casas con más adeudo", cat: dCasas.col(1), series: [{ nombre: "Vencido", ref: dCasas.col(2), color: COLOR.rojo }], formato: pesos, formatoEje: MILES },
    ]);
  }
  T.cerrar("Contiene nombres y adeudos: es para la administración, no para compartir con residentes.");
  return L.terminar();
}

/** Recuperación de cartera de un año en Excel: por mes, por casa y por recibo. Lleva nombres: es para la administración y el contador. */
export async function libroCarteraAnual(r: RecuperacionAnual, marca: Marca): Promise<Buffer> {
  const casas = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;
  const cierre = r.enCurso ? "Vencido hoy" : "Vencido al cierre";
  const alcance = r.historico
    ? `. De ${nombreMesLargo(r.historico.desde)} a ${nombreMesLargo(r.historico.hasta)}, según los cortes de morosidad`
    : r.desde.endsWith("-01") ? "" : `. Empieza en ${nombreMesLargo(r.desde)}, el primer mes completo en Condomia`;
  const medido = r.historico?.medidoDesde ? ` desde ${nombreMesLargo(r.historico.medidoDesde)}` : "";
  const porCasa = (k: "inicio" | "nuevo" | "recuperado" | "cierre") => Math.round(r.casas.reduce((s, c) => s + c[k], 0) * 100) / 100;
  const nota = `Al ${r.corte.split("-").reverse().join("/")}${r.enCurso ? ", año en curso: cifras parciales" : ""}${alcance}`;
  const L = new LibroMarca(marca);
  const T = new Tablero(L, "Cartera anual", {
    titulo: `Recuperación de cartera · Anual ${r.anio}`,
    nota,
    tarjetas: [
      { rotulo: "Vencido al inicio", valor: r.inicio, formato: DINERO_CORTO, nota: r.casasInicio === null ? `al iniciar ${nombreMesLargo(r.desde)}` : casas(r.casasInicio), color: COLOR.marino },
      { rotulo: "Vencido nuevo", valor: r.nuevo, formato: DINERO_CORTO, nota: "sin pagar a tiempo", color: COLOR.naranja },
      { rotulo: "Recuperado", valor: r.recuperado, formato: DINERO_CORTO, nota: "de meses anteriores", color: COLOR.verde },
      { rotulo: "% recuperado", valor: r.porcentaje === null ? "Sin adeudo" : r.porcentaje / 100, formato: "0.0%", nota: "del inicio más lo nuevo", color: COLOR.verde },
      { rotulo: cierre, valor: r.cierre, formato: DINERO_CORTO, nota: casas(r.casasCierre), color: COLOR.rojo, alerta: r.cierre > r.inicio },
      { rotulo: "Al corriente", valor: r.casas.filter((c) => c.situacion === "Al corriente").length, nota: "casas que pagaron todo", color: COLOR.azul },
    ],
  });
  const dinero = (titulo: string, suma = true): Columna => ({ titulo, ancho: 17, tipo: "dinero", suma });
  L.hojaTabla("Por mes", {
    titulo: `Movimiento de la cartera por mes · ${r.anio}`,
    nota,
    color: COLOR.azul,
    sinFiltro: true,
    columnas: [{ titulo: "Mes", ancho: 14, tipo: "mes" }, dinero("Al inicio", false), dinero("Vencido nuevo", false), dinero("Recuperado", false), { titulo: "% recuperado", ancho: 15, tipo: "pct" }, dinero("Otras bajas", false), dinero("Al cierre", false), { titulo: "Casas", ancho: 10, tipo: "entero" }],
    filas: r.porMes.map((m) => [fechaCelda(`${m.clave}-01`), m.inicio, m.nuevo, m.recuperado, m.porcentaje === null ? null : m.porcentaje / 100, m.otros, m.cierre, m.casas]),
  });
  L.hojaTabla("Movimiento", {
    titulo: `Cómo se movió la cartera en ${r.anio}`,
    nota,
    color: COLOR.marino,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Concepto", ancho: 58 }, dinero("Monto", false)],
    filas: [
      [`Cartera vencida al iniciar ${nombreMesLargo(r.desde)}`, r.inicio],
      ["+ Cuotas que terminaron su mes sin pagarse", r.nuevo],
      ["− Recuperado", -r.recuperado],
      ["− Marcado como pagado sin recibo", -r.sinRecibo],
      ["− Cuotas canceladas", -r.canceladas],
      ["− Resto del fondo de reserva que aún no vence", -r.porPlazo],
      ["− Recargos quitados en los libros", -r.recargosQuitados],
      ["− Diferencias sin recibo", -r.sinExplicar],
      ["− Ajustes por centavos", -r.centavos],
      [`= ${cierre}`, r.cierre],
      [null, null],
      [`Cobrado de adeudos de meses anteriores${medido}`, r.cobrado.vencido],
      [`Cobrado de cuotas en su mes${medido}`, r.cobrado.delMes],
      [`Cobrado por adelantado${medido}`, r.cobrado.antes],
      [`Total cobrado de cuotas${medido}`, r.cobrado.total],
      [`De lo recuperado, sin ingreso nuevo (saldo a favor o depósito ya registrado)${medido}`, r.sinIngreso],
      [null, null],
      ...r.tipos.flatMap((t) => [[`${t.nombre}: recuperado`, t.recuperado], [`${t.nombre}: ${cierre.toLowerCase()}`, t.cierre]]),
    ],
  });
  L.hojaTabla("Por casa", {
    titulo: `Movimiento por casa · ${r.anio}`,
    nota: `${nota}${r.casasDesde === r.desde ? "" : `. Por casa, el inicio es el de ${nombreMesLargo(r.casasDesde)}`}. Contiene nombres y adeudos: es para la administración`,
    color: COLOR.rojo,
    columnas: [{ titulo: "Casa", ancho: 10 }, { titulo: "Propietario", ancho: 32 }, dinero("Al inicio"), dinero("Vencido nuevo"), dinero("Recuperado"), { titulo: "Meses con pago", ancho: 15, tipo: "entero" }, dinero(cierre), { titulo: "Meses que debe", ancho: 15, tipo: "entero" }, { titulo: "Debe desde", ancho: 14, tipo: "mes" }, { titulo: "Situación", ancho: 18, tipo: "estado" }],
    filas: r.casas.map((c) => [c.unidad, c.propietario, c.inicio, c.nuevo, c.recuperado, c.mesesConPago || null, c.cierre, c.meses || null, c.desde ? fechaCelda(`${c.desde}-01`) : null, c.situacion]),
    total: ["Total", casas(r.casas.length), porCasa("inicio"), porCasa("nuevo"), porCasa("recuperado"), null, porCasa("cierre"), null, null, null],
    vacio: "Sin cartera vencida en el año.",
  });
  L.hojaTabla("Pagos recuperados", {
    titulo: `Pagos de ${r.anio} a cuotas ya vencidas${medido}`,
    nota,
    color: COLOR.verde,
    columnas: [{ titulo: "Fecha", ancho: 13, tipo: "fecha" }, { titulo: "Recibo", ancho: 16 }, { titulo: "Casa", ancho: 10 }, { titulo: "Cuota", ancho: 36 }, { titulo: "Tipo", ancho: 20 }, { titulo: "Meses de atraso", ancho: 16, tipo: "entero" }, { titulo: "Forma de pago", ancho: 18 }, { titulo: "Ingreso nuevo", ancho: 15 }, dinero("Recuperado")],
    filas: r.pagos.map((p) => [fechaCelda(p.fecha), p.folio, p.unidad, p.concepto, p.tipo, p.atraso, METODO[p.metodo] ?? p.metodo, p.sinIngreso ? "No" : "Sí", p.monto]),
    total: ["Total", `${r.pagos.length} pagos`, null, null, null, null, null, null, r.cobrado.vencido],
    vacio: "No hubo pagos de adeudos anteriores.",
  });
  hojaAntiguedad(L, r, nota);
  L.hojaTabla("Criterio", {
    titulo: "Qué criterio usa este reporte",
    color: COLOR.neutro,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Dato", ancho: 26 }, { titulo: "Cómo se calcula", ancho: 90 }],
    filas: [
      ["Periodo", `De ${nombreMesLargo(r.desde)} a ${nombreMesLargo(r.hasta)}. Es la suma de los reportes mensuales.`],
      ...(r.historico ? [["Meses anteriores a Condomia", `De ${nombreMesLargo(r.historico.desde)} a ${nombreMesLargo(r.historico.hasta)}: lo recuperado es lo que bajó cada cuota vencida entre un corte de morosidad y el siguiente, o los recibos cuando ya los había. El fondo de reserva todavía no vencía.`]] : []),
      ["Vencido", "Toda cuota que no se pagó completa al terminar su mes de pago. Cuenta desde el primer mes, aunque el reglamento llame moroso a quien debe más."],
      ["Recuperado", "Pagos a cuotas que ya estaban vencidas al empezar el mes en que se pagaron."],
      ["% recuperado del año", "Lo recuperado entre lo vencido al inicio más lo que venció después. No es el promedio de los meses."],
      ["Recargos", "Se cuentan junto con su cuota desde que venció, porque Condomia no guarda el día en que se aplicaron."],
      ["Correcciones", "Si un pago o una cuota se corrige después, el reporte se recalcula."],
    ],
  });
  const D = new HojaDatos(L);
  const col = (titulo: string) => ({ titulo, ancho: 18, tipo: "dinero" as const });
  const dMes = D.agregar("Evolución por mes", [{ titulo: "Mes", ancho: 44 }, col("Recuperado"), col("Vencido nuevo"), col("Al cierre")], r.porMes.map((m) => [m.mes, m.recuperado, m.nuevo, m.cierre]));
  const pesos = '"$"#,##0';
  T.renglon(17, [
    { desde: 0, hasta: 3, tipo: "columnas", titulo: "Recuperado y vencido nuevo por mes", cat: dMes.col(1), series: [{ nombre: "Recuperado", ref: dMes.col(2), color: COLOR.verde }, { nombre: "Vencido nuevo", ref: dMes.col(3), color: COLOR.naranja }], formato: pesos, formatoEje: MILES, etiquetas: false },
    { desde: 3, hasta: 6, tipo: "columnas", titulo: "Cartera vencida al cierre de cada mes", cat: dMes.col(1), series: [{ nombre: "Vencido", ref: dMes.col(4), color: COLOR.marino }], formato: pesos, formatoEje: MILES, maximo: tope(r.porMes.map((m) => m.cierre)) },
  ]);
  const mayores = r.casas.filter((c) => c.cierre > 0).sort((a, b) => b.cierre - a.cierre).slice(0, 10);
  if (mayores.length) {
    const dCasas = D.agregar("Casas con más adeudo", [{ titulo: "Casa", ancho: 44 }, col("Vencido")], mayores.map((c) => [`Casa ${c.unidad}`, c.cierre]));
    T.renglon(17, [
      { desde: 0, hasta: 3, ...graficaAntiguedad(D, r) },
      { desde: 3, hasta: 6, tipo: "barras", titulo: "Casas con más adeudo", cat: dCasas.col(1), series: [{ nombre: "Vencido", ref: dCasas.col(2), color: COLOR.rojo }], formato: pesos, formatoEje: MILES },
    ]);
  }
  T.cerrar("Contiene nombres y adeudos: es para la administración, no para compartir con residentes.");
  return L.terminar();
}
