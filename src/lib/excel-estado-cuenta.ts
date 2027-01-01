import { COLOR, fechaCelda, LibroMarca } from "@/lib/excel-marca";
import { nombreMesLargo } from "@/lib/informe-residentes";
import type { EstadoCuenta } from "@/lib/estado-cuenta";
import type { Marca } from "@/lib/logo";

const TIPO: Record<string, string> = { pago: "Pago", ingreso: "Ingreso", gasto: "Gasto", devolucion: "Devolución", traspaso: "Traspaso" };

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
      { titulo: "Tipo", ancho: 13 },
      { titulo: "Concepto", ancho: 34 },
      { titulo: "Detalle", ancho: 48 },
      { titulo: "Referencia", ancho: 20 },
      { titulo: "Ingreso", ancho: 15, tipo: "dinero" },
      { titulo: "Egreso", ancho: 15, tipo: "dinero" },
      { titulo: "Saldo", ancho: 16, tipo: "dinero" },
    ],
    filas: [
      [fechaCelda(`${e.mes}-01`), null, "Saldo inicial", null, null, null, null, e.saldoInicial],
      ...e.movimientos.map((m) => [fechaCelda(m.fecha), TIPO[m.tipo] ?? m.tipo, m.concepto, m.detalle, m.referencia, m.ingreso || null, m.egreso || null, m.saldo]),
    ],
    total: ["Totales del mes", `${e.movimientos.length} movimientos`, null, null, null, e.ingresos, e.egresos, e.saldoFinal],
    vacio: `No hubo movimientos en ${periodo}.`,
  });
  return L.terminar();
}
