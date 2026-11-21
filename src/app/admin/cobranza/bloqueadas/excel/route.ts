import { type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { contextoRol } from "@/lib/contexto";

type Fila = { unidad: string; propietario: string | null; meses_adeudo: number; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null; moroso: boolean; convenio: boolean; fondo_vencido: boolean; convenio_fondo: boolean };

const NUM = '#,##0.00;[Red]-#,##0.00;"-"';
const fechaMx = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

function hoja(wb: ExcelJS.Workbook, nombre: string, condominio: string, titulo: string, columnas: string[], anchos: number[], filas: (string | number)[][], totales: (string | number)[], columnasNumero: number[]) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 5 }] });
  ws.addRow([condominio.toUpperCase()]).font = { bold: true, size: 14 };
  ws.addRow([titulo]).font = { bold: true };
  ws.addRow([`Al ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}`]);
  ws.addRow([]);
  const enc = ws.addRow(columnas);
  enc.font = { bold: true, color: { argb: "FFFFFFFF" } };
  enc.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  enc.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF132C4B" } }));
  filas.forEach((f) => ws.addRow(f));
  ws.addRow(totales).font = { bold: true };
  columnasNumero.forEach((c) => (ws.getColumn(c).numFmt = NUM));
  ws.columns.forEach((c, i) => (c.width = anchos[i]));
}

/** Excel de unidades bloqueadas en reservaciones y pases, con reportes separados: ?motivo=morosidad | fondo (sin parámetro: ambos en hojas distintas). */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite", "contador"]);
  const motivo = request.nextUrl.searchParams.get("motivo");
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const todas = ((data ?? []) as Fila[]).map((f) => ({ ...f, saldo_morosidad: Number(f.saldo_morosidad), saldo_fondo: Number(f.saldo_fondo) }));

  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";

  if (motivo !== "fondo") {
    const mor = todas.filter((f) => f.moroso);
    hoja(
      wb, "Morosidad", condominio.nombre, "UNIDADES BLOQUEADAS POR MOROSIDAD (RESERVACIONES Y PASES)",
      ["UNIDAD", "PROPIETARIO", "MESES DE ADEUDO", "SALDO VENCIDO", "CONVENIO", "ESTADO"], [9, 34, 16, 16, 12, 24],
      mor.map((f) => [f.unidad, f.propietario ?? "", f.meses_adeudo, f.saldo_morosidad, f.convenio ? "Sí" : "No", f.convenio ? "Desbloqueada por convenio" : "Bloqueada"]),
      ["TOTAL", `${mor.length} unidades`, "", mor.reduce((s, f) => s + f.saldo_morosidad, 0), `${mor.filter((f) => f.convenio).length} con convenio`, `${mor.filter((f) => !f.convenio).length} bloqueadas`], [4],
    );
  }
  if (motivo !== "morosidad") {
    const fon = todas.filter((f) => f.fondo_desde);
    hoja(
      wb, "Fondo de reserva", condominio.nombre, "UNIDADES BLOQUEADAS POR FONDO DE RESERVA (RESERVACIONES Y PASES)",
      ["UNIDAD", "PROPIETARIO", "SALDO FONDO DE RESERVA", "BLOQUEO DESDE", "CONVENIO", "ESTADO"], [9, 34, 20, 16, 12, 26],
      fon.map((f) => [f.unidad, f.propietario ?? "", f.saldo_fondo, fechaMx(f.fondo_desde!), f.convenio_fondo ? "Sí" : "No", f.convenio_fondo ? "Desbloqueada por convenio" : f.por_fondo ? "Bloqueada" : "Próxima a bloquearse"]),
      ["TOTAL", `${fon.length} unidades`, fon.reduce((s, f) => s + f.saldo_fondo, 0), "", `${fon.filter((f) => f.convenio_fondo).length} con convenio`, `${fon.filter((f) => f.por_fondo).length} bloqueadas hoy`], [3],
    );
  }

  const buf = await wb.xlsx.writeBuffer();
  const sufijo = motivo === "morosidad" ? " morosidad" : motivo === "fondo" ? " fondo de reserva" : "";
  const nombre = `Unidades bloqueadas${sufijo} ${condominio.nombre}.xlsx`.replace(/[^\w .-]/g, "");
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
