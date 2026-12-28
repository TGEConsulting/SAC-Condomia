import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { cargarCobranzaMes, resumenCobranza } from "@/lib/cobranza-mes";
import { COLOR, descargarExcel, DINERO_CORTO, HojaDatos, LibroMarca, mayuscula, MILES, Tablero } from "@/lib/excel-marca";
import { MESES_LARGO } from "@/lib/finanzas";
import { cargarMarca } from "@/lib/logo";

/** Excel de la cobranza de un mes: tablero con gráficas y el detalle por unidad. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite", "contador"]);
  const mes = request.nextUrl.searchParams.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Mes inválido", { status: 400 });
  const [filas, marca] = await Promise.all([cargarCobranzaMes(supabase, condominioId, mes, hoyISO()), cargarMarca(condominio)]);
  const r = resumenCobranza(filas);
  const [a, m] = mes.split("-").map(Number);
  const periodo = `${MESES_LARGO[m - 1].toLowerCase()} de ${a}`;
  const suma = (k: "cuota" | "fondo" | "recargo") => filas.reduce((s, f) => s + f[k], 0);
  const conSaldo = filas.filter((f) => f.saldo > 0.009);

  const L = new LibroMarca(marca);
  const T = new Tablero(L, "Tablero", {
    titulo: `Cobranza de ${periodo}`,
    tarjetas: [
      { rotulo: "Por cobrar en el mes", valor: r.total, formato: DINERO_CORTO, nota: `${r.unidades} unidades, con recargos`, color: COLOR.marino },
      { rotulo: "Cobrado", valor: r.pagado, formato: DINERO_CORTO, nota: `${r.porcentaje.toFixed(1)} % del total`, color: COLOR.azul },
      { rotulo: "Falta cobrar", valor: r.saldo, formato: DINERO_CORTO, nota: `${conSaldo.length} unidades con saldo`, color: COLOR.rojo, alerta: r.saldo > 0.009 },
      { rotulo: "Unidades que ya pagaron", valor: `${r.pagadas} de ${r.unidades}`, nota: r.unidades ? `${Math.round((r.pagadas / r.unidades) * 100)} % de las unidades` : undefined, color: COLOR.verde },
    ],
  });
  L.hojaTabla(`Cobranza ${mes}`, {
    titulo: `Cobranza de ${periodo} por unidad`,
    color: COLOR.azul,
    fijas: 1,
    columnas: [
      { titulo: "Unidad", ancho: 10 },
      { titulo: "Propietario", ancho: 34 },
      { titulo: "Cuota", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Fondo de reserva", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Recargo", ancho: 12, tipo: "dinero", suma: true },
      { titulo: "Total", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Pagado", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Saldo", ancho: 14, tipo: "dinero", suma: true },
      { titulo: "Estado", ancho: 13, tipo: "estado" },
    ],
    filas: filas.map((f) => [f.unidad, f.propietario, f.cuota, f.fondo, f.recargo, f.total, f.pagado, f.saldo, mayuscula(f.estado)]),
    total: ["Total", `${r.pagadas} de ${r.unidades} pagadas`, suma("cuota"), suma("fondo"), suma("recargo"), r.total, r.pagado, r.saldo, `${r.porcentaje.toFixed(1)} %`],
    vacio: `Sin cuotas en ${periodo}.`,
  });

  if (filas.length) {
    const D = new HojaDatos(L);
    const cuenta = (e: string) => filas.filter((f) => f.estado === e).length;
    const estados = ([["Pagadas", "pagada", COLOR.verde], ["Pago parcial", "parcial", COLOR.azul], ["Pendientes", "pendiente", COLOR.neutro], ["Vencidas", "vencida", COLOR.rojo]] as const).filter(([, e]) => cuenta(e) > 0);
    const dEst = D.agregar("Unidades por estado", [{ titulo: "Estado", ancho: 44 }, { titulo: "Unidades", ancho: 18, tipo: "entero" }], estados.map(([n, e]) => [n, cuenta(e)]));
    const mayores = [...conSaldo].sort((x, y) => y.saldo - x.saldo).slice(0, 12);
    const dSal = D.agregar("Saldos más altos del mes", [{ titulo: "Unidad", ancho: 44 }, { titulo: "Saldo", ancho: 18, tipo: "dinero" }], mayores.map((f) => [`Unidad ${f.unidad}`, f.saldo]));
    const dMon = D.agregar("Cobrado y por cobrar", [{ titulo: "Concepto", ancho: 44 }, { titulo: "Monto", ancho: 18, tipo: "dinero" }], [["Cobrado", r.pagado], ["Falta cobrar", r.saldo]]);
    T.renglon(17, [
      { desde: 0, hasta: 2, tipo: "dona", titulo: "Unidades por estado", cat: dEst.col(1), series: [{ nombre: "Unidades", ref: dEst.col(2), color: COLOR.azul }], colores: estados.map(([, , c]) => c) },
      { desde: 2, hasta: 4, tipo: "dona", titulo: "Dinero cobrado y por cobrar", cat: dMon.col(1), series: [{ nombre: "Monto", ref: dMon.col(2), color: COLOR.azul }], colores: [COLOR.azul, COLOR.neutro] },
    ]);
    if (mayores.length) T.renglon(Math.max(10, mayores.length + 7), [{ desde: 0, hasta: 4, tipo: "barras", titulo: "Saldos más altos del mes", cat: dSal.col(1), series: [{ nombre: "Saldo", ref: dSal.col(2), color: COLOR.rojo }], formato: '"$"#,##0', formatoEje: (mayores[0]?.saldo ?? 0) > 9000 ? MILES : undefined }]);
  }
  T.cerrar("El detalle por unidad está en la hoja siguiente. Contiene nombres y adeudos: es para la administración.");
  return descargarExcel(await L.terminar(), `Cobranza ${condominio.nombre} ${mes}.xlsx`);
}
