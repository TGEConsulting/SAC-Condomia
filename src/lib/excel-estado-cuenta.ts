import { COLOR, fechaCelda, LibroMarca } from "@/lib/excel-marca";
import { nombreMesLargo } from "@/lib/informe-residentes";
import type { EstadoCuenta } from "@/lib/estado-cuenta";
import type { Marca } from "@/lib/logo";


/** Estado de cuenta bancario de un mes en Excel: saldo inicial, movimientos en orden cronológico con su saldo y totales. */
export async function libroEstadoCuenta(e: EstadoCuenta, marca: Marca): Promise<Buffer> {
  const periodo = nombreMesLargo(e.mes);
  const L = new LibroMarca(marca);
  L.hojaTabla("Estado de cuenta", {
    titulo: `Estado de cuenta · ${periodo}`,
    nota: `${e.nombreCuenta}${e.enCurso ? " · mes en curso, cifras al día de hoy" : ""}`,
    color: COLOR.marino,
    columnas: [
      { titulo: "Fecha", ancho: 13, tipo: "fecha" },
      { titulo: "Concepto", ancho: 34 },
      { titulo: "Tipo", ancho: 26 },
      { titulo: "Detalle", ancho: 48 },
      { titulo: "Referencia", ancho: 20 },
      { titulo: "Ingreso", ancho: 15, tipo: "dinero" },
      { titulo: "Egreso", ancho: 15, tipo: "dinero" },
      { titulo: "Saldo", ancho: 16, tipo: "dinero" },
    ],
    filas: [
      [fechaCelda(`${e.mes}-01`), "Saldo inicial", null, null, null, null, null, e.saldoInicial],
      ...e.movimientos.map((m) => [fechaCelda(m.fecha), m.concepto, m.clase, m.detalle, m.referencia, m.ingreso || null, m.egreso || null, m.saldo]),
    ],
    total: ["Totales del mes", `${e.movimientos.length} movimientos`, null, null, null, e.ingresos, e.egresos, e.saldoFinal],
    vacio: `No hubo movimientos en ${periodo}.`,
  });
  L.hojaTabla("Por tipo", {
    titulo: `Ingresos y egresos por tipo · ${periodo}`,
    nota: e.nombreCuenta,
    color: COLOR.verde,
    sinFiltro: true,
    columnas: [{ titulo: "Tipo", ancho: 34 }, { titulo: "Movimientos", ancho: 14, tipo: "entero" }, { titulo: "Ingreso", ancho: 16, tipo: "dinero" }, { titulo: "Egreso", ancho: 16, tipo: "dinero" }],
    filas: [
      ...e.porTipoIngreso.map((t) => [t.clase, t.movimientos, t.monto, null]),
      ...e.porTipoEgreso.map((t) => [t.clase, t.movimientos, null, t.monto]),
    ],
    total: ["Total", e.movimientos.length, e.ingresos, e.egresos],
    vacio: `No hubo movimientos en ${periodo}.`,
  });
  return L.terminar();
}
