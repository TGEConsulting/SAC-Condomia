import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { COLOR, descargarExcel, DINERO_CORTO, fechaCelda, HojaDatos, LibroMarca, Tablero } from "@/lib/excel-marca";
import { cargarMarca } from "@/lib/logo";

type Fila = { unidad: string; propietario: string | null; meses_adeudo: number; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null; moroso: boolean; convenio: boolean; fondo_vencido: boolean; convenio_fondo: boolean };

/** Excel de unidades bloqueadas en reservaciones y pases, con reportes separados: ?motivo=morosidad | fondo (sin parámetro: ambos en hojas distintas). */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite", "contador"]);
  const motivo = request.nextUrl.searchParams.get("motivo");
  const [{ data }, marca] = await Promise.all([supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }), cargarMarca(condominio)]);
  const todas = ((data ?? []) as Fila[]).map((f) => ({ ...f, saldo_morosidad: Number(f.saldo_morosidad), saldo_fondo: Number(f.saldo_fondo) }));
  const mor = motivo === "fondo" ? [] : todas.filter((f) => f.moroso);
  const fon = motivo === "morosidad" ? [] : todas.filter((f) => f.fondo_desde);
  const bloqueadas = new Set([...mor.filter((f) => f.por_morosidad), ...fon.filter((f) => f.por_fondo)].map((f) => f.unidad)).size;
  const convenios = new Set([...mor.filter((f) => f.convenio), ...fon.filter((f) => f.convenio_fondo)].map((f) => f.unidad)).size;
  const saldoMor = mor.reduce((s, f) => s + f.saldo_morosidad, 0);
  const saldoFon = fon.reduce((s, f) => s + f.saldo_fondo, 0);

  const L = new LibroMarca(marca);
  const T = new Tablero(L, "Tablero", {
    titulo: `Unidades bloqueadas en reservaciones y pases${motivo === "morosidad" ? " por morosidad" : motivo === "fondo" ? " por fondo de reserva" : ""}`,
    tarjetas: [
      { rotulo: "Unidades bloqueadas hoy", valor: bloqueadas, nota: "sin reservaciones ni pases", color: COLOR.rojo, alerta: bloqueadas > 0 },
      { rotulo: "Con convenio de pago", valor: convenios, nota: "no se bloquean mientras cumplan", color: COLOR.verde },
      ...(motivo === "fondo" ? [] : [{ rotulo: "Adeudo de cuotas", valor: saldoMor, formato: DINERO_CORTO, nota: `${mor.length} unidades`, color: COLOR.azul }]),
      ...(motivo === "morosidad" ? [] : [{ rotulo: "Adeudo del fondo de reserva", valor: saldoFon, formato: DINERO_CORTO, nota: `${fon.length} unidades`, color: COLOR.naranja }]),
    ],
  });
  const columnasT = 2 + (motivo ? 1 : 2);

  if (motivo !== "fondo")
    L.hojaTabla("Morosidad", {
      titulo: "Unidades bloqueadas por morosidad",
      color: COLOR.azul,
      vertical: true,
      fijas: 1,
      columnas: [
        { titulo: "Unidad", ancho: 10 },
        { titulo: "Propietario", ancho: 34 },
        { titulo: "Meses de adeudo", ancho: 12, tipo: "entero" },
        { titulo: "Saldo vencido", ancho: 16, tipo: "dinero", suma: true },
        { titulo: "Estado", ancho: 26, tipo: "estado" },
      ],
      filas: mor.map((f) => [f.unidad, f.propietario, f.meses_adeudo, f.saldo_morosidad, f.convenio ? "Desbloqueada por convenio" : "Bloqueada"]),
      total: ["Total", `${mor.length} unidades`, null, saldoMor, `${mor.filter((f) => !f.convenio).length} bloqueadas`],
      vacio: "Ninguna unidad está bloqueada por morosidad.",
    });
  if (motivo !== "morosidad")
    L.hojaTabla("Fondo de reserva", {
      titulo: "Unidades bloqueadas por fondo de reserva",
      color: COLOR.naranja,
      vertical: true,
      fijas: 1,
      columnas: [
        { titulo: "Unidad", ancho: 10 },
        { titulo: "Propietario", ancho: 34 },
        { titulo: "Saldo del fondo", ancho: 16, tipo: "dinero", suma: true },
        { titulo: "Bloqueo desde", ancho: 14, tipo: "fecha" },
        { titulo: "Estado", ancho: 26, tipo: "estado" },
      ],
      filas: fon.map((f) => [f.unidad, f.propietario, f.saldo_fondo, fechaCelda(f.fondo_desde), f.convenio_fondo ? "Desbloqueada por convenio" : f.por_fondo ? "Bloqueada" : "Próxima a bloquearse"]),
      total: ["Total", `${fon.length} unidades`, saldoFon, null, `${fon.filter((f) => f.por_fondo).length} bloqueadas hoy`],
      vacio: "Ninguna unidad está bloqueada por el fondo de reserva.",
    });

  if (mor.length || fon.length) {
    const D = new HojaDatos(L);
    const estados = [
      ["Bloqueadas por morosidad", mor.filter((f) => f.por_morosidad).length],
      ["Bloqueadas por fondo de reserva", fon.filter((f) => f.por_fondo).length],
      ["Con convenio", convenios],
      ["Próximas a bloquearse", fon.filter((f) => !f.fondo_vencido && !f.convenio_fondo).length],
    ].filter(([, n]) => Number(n) > 0);
    const dEst = D.agregar("Unidades por situación", [{ titulo: "Situación", ancho: 44 }, { titulo: "Unidades", ancho: 18, tipo: "entero" }], estados);
    T.renglon(13, [{ desde: 0, hasta: columnasT, tipo: "barras", titulo: "Unidades por situación", cat: dEst.col(1), series: [{ nombre: "Unidades", ref: dEst.col(2), color: COLOR.azul }] }]);
    const mayores = [...new Map([...mor, ...fon].map((f) => [f.unidad, f])).values()].sort((a, b) => b.saldo_morosidad + b.saldo_fondo - a.saldo_morosidad - a.saldo_fondo).slice(0, 12);
    const dSal = D.agregar("Unidades con más adeudo", [{ titulo: "Unidad", ancho: 44 }, { titulo: "Cuotas", ancho: 18, tipo: "dinero" }, { titulo: "Fondo de reserva", ancho: 18, tipo: "dinero" }], mayores.map((f) => [`Unidad ${f.unidad}`, motivo === "fondo" ? 0 : f.saldo_morosidad, motivo === "morosidad" ? 0 : f.saldo_fondo]));
    const series = [
      ...(motivo === "fondo" ? [] : [{ nombre: "Cuotas", ref: dSal.col(2), color: COLOR.azul }]),
      ...(motivo === "morosidad" ? [] : [{ nombre: "Fondo de reserva", ref: dSal.col(3), color: COLOR.naranja }]),
    ];
    T.renglon(Math.max(12, mayores.length + 8), [{ desde: 0, hasta: columnasT, tipo: "apiladas", titulo: "Unidades con más adeudo", cat: dSal.col(1), series, formato: '"$"#,##0' }]);
  }
  T.cerrar("El detalle por unidad está en las hojas siguientes. Contiene nombres y adeudos: es para la administración.");
  const sufijo = motivo === "morosidad" ? " morosidad" : motivo === "fondo" ? " fondo de reserva" : "";
  return descargarExcel(await L.terminar(), `Unidades bloqueadas${sufijo} ${condominio.nombre}.xlsx`);
}
