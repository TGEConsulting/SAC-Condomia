import { type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { cargarCobranzaMes, resumenCobranza } from "@/lib/cobranza-mes";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const NUM = '#,##0.00;[Red]-#,##0.00;"-"';

/** Excel de la cobranza de un mes por unidad. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite", "contador"]);
  const mes = request.nextUrl.searchParams.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Mes inválido", { status: 400 });
  const filas = await cargarCobranzaMes(supabase, condominioId, mes, hoyISO());
  const r = resumenCobranza(filas);
  const [a, m] = mes.split("-").map(Number);

  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  const ws = wb.addWorksheet(`Cobranza ${mes}`, { views: [{ state: "frozen", ySplit: 4 }] });
  ws.addRow([condominio.nombre.toUpperCase()]).font = { bold: true, size: 14 };
  ws.addRow([`COBRANZA DE ${MESES[m - 1].toUpperCase()} DE ${a}`]).font = { bold: true };
  ws.addRow([]);
  const enc = ws.addRow(["UNIDAD", "PROPIETARIO", "CUOTA", "FONDO DE RESERVA", "RECARGO", "TOTAL", "PAGADO", "SALDO", "ESTADO"]);
  enc.font = { bold: true, color: { argb: "FFFFFFFF" } };
  enc.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF132C4B" } }));
  for (const f of filas) ws.addRow([f.unidad, f.propietario ?? "", f.cuota, f.fondo, f.recargo, f.total, f.pagado, f.saldo, f.estado]);
  const tot = ws.addRow(["TOTAL", `${r.pagadas} de ${r.unidades} unidades pagadas`, filas.reduce((s, f) => s + f.cuota, 0), filas.reduce((s, f) => s + f.fondo, 0), filas.reduce((s, f) => s + f.recargo, 0), r.total, r.pagado, r.saldo, `${r.porcentaje.toFixed(1)} %`]);
  tot.font = { bold: true };
  [3, 4, 5, 6, 7, 8].forEach((c) => (ws.getColumn(c).numFmt = NUM));
  ws.columns.forEach((c, i) => (c.width = [9, 34, 14, 18, 12, 14, 14, 14, 12][i]));

  const buf = await wb.xlsx.writeBuffer();
  const nombre = `Cobranza ${condominio.nombre} ${mes}.xlsx`.replace(/[^\w .-]/g, "");
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
