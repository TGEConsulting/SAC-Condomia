import { COLOR, DINERO_CORTO, fechaCelda, HojaDatos, LibroMarca, MILES, Tablero, type Columna } from "@/lib/excel-marca";
import { nombreMesLargo, type InformeResidentes } from "@/lib/informe-residentes";
import type { Marca } from "@/lib/logo";

const suma = (l: { monto: number }[]) => l.reduce((s, x) => s + x.monto, 0);

/** Informe mensual a residentes en Excel. Sin nombres; sin `conLista`, la morosidad y los bloqueos van solo como totales. */
export async function libroInforme(r: InformeResidentes, marca: Marca, conLista: boolean): Promise<Buffer> {
  const periodo = nombreMesLargo(r.mes);
  const alCorte = `Al ${r.corte.split("-").reverse().join("/")}`;
  const L = new LibroMarca(marca);
  const T = new Tablero(L, "Informe", {
    titulo: `Informe mensual a residentes · ${periodo}`,
    nota: r.enCurso ? "Mes en curso: cifras parciales" : alCorte,
    tarjetas: [
      { rotulo: "Ingresos", valor: r.totalIngresos, formato: DINERO_CORTO, nota: "cuotas y otros", color: COLOR.azul },
      { rotulo: "Gastos", valor: r.totalGastos, formato: DINERO_CORTO, nota: `${r.gastos.length} categorías`, color: COLOR.naranja, alerta: r.totalGastos > r.totalIngresos },
      { rotulo: "Saldo en bancos", valor: r.saldoFinal, formato: DINERO_CORTO, nota: r.enCurso ? "a hoy" : "al cierre del mes", color: COLOR.marino },
      { rotulo: "Cuotas cobradas", valor: r.cobranza.porcentaje / 100, formato: "0%", nota: `${r.cobranza.pagadas} de ${r.cobranza.casas} casas`, color: COLOR.verde },
      { rotulo: "Casas con adeudo", valor: r.morosidad.length, nota: `$${Math.round(r.totalMora).toLocaleString("es-MX")} con recargos`, color: COLOR.rojo },
      { rotulo: "Casas bloqueadas", valor: r.bloqueadas.length, nota: "sin reservaciones ni pases", color: COLOR.rojo },
    ],
  });

  const dinero = (titulo: string, suma = true): Columna => ({ titulo, ancho: 18, tipo: "dinero", suma });
  L.hojaTabla("Ingresos y gastos", {
    titulo: `Ingresos y gastos de ${periodo}`,
    color: COLOR.azul,
    vertical: true,
    sinFiltro: true,
    nota: `Resultado del mes: ${(r.totalIngresos - r.totalGastos).toLocaleString("es-MX", { style: "currency", currency: "MXN" })}`,
    columnas: [{ titulo: "Concepto", ancho: 44 }, { titulo: "Tipo", ancho: 18 }, dinero("Ingreso"), dinero("Gasto")],
    filas: [...r.ingresos.map((x) => [x.nombre, "Ingreso", x.monto, null]), ...r.gastos.map((x) => [x.nombre, `Gasto ${x.tipo.toLowerCase()}`, null, x.monto])],
    total: ["Total", null, r.totalIngresos, r.totalGastos],
    vacio: "Sin movimientos en el mes.",
  });
  L.hojaTabla("Saldos y pagos", {
    titulo: "Dinero disponible y pagos pendientes",
    nota: r.enCurso ? alCorte : `Saldos al cierre de ${periodo}; por pagar ${alCorte.toLowerCase()}`,
    color: COLOR.marino,
    vertical: true,
    sinFiltro: true,
    columnas: [{ titulo: "Concepto", ancho: 48 }, { titulo: "Grupo", ancho: 26 }, dinero("Monto", false)],
    filas: [
      ...r.cuentas.map((x) => [x.nombre, "Cuentas del condominio", x.monto]),
      ["Total en bancos y caja", "Cuentas del condominio", r.saldoFinal],
      ...r.fondos.map((x) => [x.nombre, "Reparto por fondo", x.monto]),
      ...r.porPagar.map((x) => [x.nombre, "Por pagar a proveedores", x.monto]),
      ...(r.porPagar.length ? [["Total por pagar", "Por pagar a proveedores", suma(r.porPagar)]] : []),
    ],
  });
  if (r.presupuesto.length) {
    const p = r.presupuesto.reduce((s, x) => s + x.presupuesto, 0);
    const g = r.presupuesto.reduce((s, x) => s + x.real, 0);
    L.hojaTabla("Presupuesto", {
      titulo: "Presupuesto del año contra lo gastado",
      nota: `Acumulado de enero a ${periodo.split(" ")[0]}`,
      color: COLOR.violeta,
      vertical: true,
      sinFiltro: true,
      columnas: [{ titulo: "Categoría", ancho: 40 }, dinero("Presupuesto"), dinero("Gastado"), dinero("Diferencia"), { titulo: "% usado", ancho: 12, tipo: "pct" }],
      filas: r.presupuesto.map((x) => [x.categoria, x.presupuesto, x.real, x.presupuesto - x.real, x.presupuesto > 0 ? x.real / x.presupuesto : null]),
      total: ["Total", p, g, p - g, p > 0 ? g / p : null],
    });
  }
  if (conLista) {
    L.hojaTabla("Morosidad por casa", {
      titulo: "Casas con adeudo de meses anteriores",
      nota: `${alCorte}, con recargos y sin nombres`,
      color: COLOR.rojo,
      vertical: true,
      columnas: [{ titulo: "Casa", ancho: 14 }, { titulo: "Meses", ancho: 12, tipo: "entero" }, { titulo: "Debe desde", ancho: 16, tipo: "mes" }, dinero("Adeudo"), { titulo: "Convenio de pago", ancho: 18, tipo: "estado" }],
      filas: r.morosidad.map((x) => [x.casa, x.meses, fechaCelda(`${x.desde}-01`), x.monto, x.convenio ? "Con convenio" : null]),
      total: ["Total", null, `${r.morosidad.length} casas`, r.totalMora, null],
      vacio: "Ninguna casa tiene adeudos de meses anteriores.",
    });
    L.hojaTabla("Casas bloqueadas", {
      titulo: "Casas bloqueadas en reservaciones y pases",
      nota: alCorte,
      color: COLOR.rojo,
      vertical: true,
      columnas: [{ titulo: "Casa", ancho: 14 }, { titulo: "Motivo", ancho: 34 }, { titulo: "Estado", ancho: 18, tipo: "estado" }],
      filas: r.bloqueadas.map((x) => [x.casa, x.motivo, "Bloqueada"]),
      total: ["Total", `${r.bloqueadas.length} casas`, null],
      vacio: "Ninguna casa está bloqueada.",
    });
  }

  const D = new HojaDatos(L);
  const [concepto, monto] = [{ titulo: "Concepto", ancho: 44 }, { titulo: "Monto", ancho: 18, tipo: "dinero" as const }];
  const dTen = D.agregar("Ingresos y gastos de los últimos seis meses", [{ titulo: "Mes", ancho: 44 }, { ...monto, titulo: "Ingresos" }, { ...monto, titulo: "Gastos" }], r.tendencia.map((t) => [t.mes, t.ingresos, t.gastos]));
  const gastos = r.gastos.slice(0, 10);
  const dGas = D.agregar("En qué se gastó", [concepto, monto], gastos.map((g) => [g.nombre, g.monto]));
  const pesos = '"$"#,##0';
  T.renglon(18, [
    { desde: 0, hasta: 3, tipo: "columnas", titulo: "Ingresos y gastos de los últimos seis meses", cat: dTen.col(1), series: [{ nombre: "Ingresos", ref: dTen.col(2), color: COLOR.azul }, { nombre: "Gastos", ref: dTen.col(3), color: COLOR.naranja }], formato: pesos, formatoEje: MILES, etiquetas: false },
    ...(gastos.length ? [{ desde: 3, hasta: 6, tipo: "barras" as const, titulo: `En qué se gastó en ${periodo.split(" ")[0]}`, cat: dGas.col(1), series: [{ nombre: "Gasto", ref: dGas.col(2), color: COLOR.naranja }], formato: pesos, formatoEje: MILES }] : []),
  ]);
  const fondos = r.fondos.filter((f) => f.monto > 0);
  const dFon = fondos.length ? D.agregar("Saldo por fondo", [concepto, monto], fondos.map((f) => [f.nombre, f.monto])) : null;
  const pres = r.presupuesto.slice(0, 9);
  const dPre = pres.length ? D.agregar("Presupuesto contra lo gastado", [concepto, { ...monto, titulo: "Presupuesto" }, { ...monto, titulo: "Gastado" }], pres.map((p) => [p.categoria, p.presupuesto, p.real])) : null;
  if (dFon || dPre)
    T.renglon(18, [
      ...(dPre ? [{ desde: 0, hasta: dFon ? 4 : 6, tipo: "barras" as const, titulo: "Presupuesto del año contra lo gastado", cat: dPre.col(1), series: [{ nombre: "Presupuesto", ref: dPre.col(2), color: COLOR.neutro }, { nombre: "Gastado", ref: dPre.col(3), color: COLOR.naranja }], formato: pesos, formatoEje: MILES, etiquetas: false }] : []),
      ...(dFon ? [{ desde: dPre ? 4 : 0, hasta: 6, tipo: "dona" as const, titulo: "Saldo por fondo", cat: dFon.col(1), series: [{ nombre: "Saldo", ref: dFon.col(2), color: COLOR.azul }], colores: [COLOR.azul, COLOR.naranja, COLOR.violeta] }] : []),
    ]);
  T.cerrar(`Información para los condóminos de ${marca.nombre}. Este informe no incluye nombres.`);
  return L.terminar();
}
