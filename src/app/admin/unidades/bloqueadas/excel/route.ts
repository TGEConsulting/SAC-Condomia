import { type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { contextoRol } from "@/lib/contexto";

type Fila = { unidad: string; propietario: string | null; meses_adeudo: number; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null };

const NUM = '#,##0.00;[Red]-#,##0.00;"-"';
const fechaMx = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Excel de las unidades bloqueadas en reservaciones y pases; respeta el filtro de la pantalla (?motivo=morosidad|fondo|proximas). */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite", "contador"]);
  const motivo = request.nextUrl.searchParams.get("motivo");
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const todas = ((data ?? []) as Fila[]).map((f) => ({ ...f, saldo_morosidad: Number(f.saldo_morosidad), saldo_fondo: Number(f.saldo_fondo) }));
  const filas = todas.filter((f) =>
    motivo === "morosidad" ? f.por_morosidad : motivo === "fondo" ? f.por_fondo : motivo === "proximas" ? !!f.fondo_desde && !f.por_fondo : f.por_morosidad || f.por_fondo,
  );
  const titulo = motivo === "morosidad" ? "Por morosidad" : motivo === "fondo" ? "Por fondo de reserva" : motivo === "proximas" ? "Fondo de reserva: se bloquean pronto" : "Bloqueadas hoy";

  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  const ws = wb.addWorksheet("Unidades bloqueadas", { views: [{ state: "frozen", ySplit: 5 }] });
  ws.addRow([condominio.nombre.toUpperCase()]).font = { bold: true, size: 14 };
  ws.addRow(["UNIDADES BLOQUEADAS: RESERVACIONES Y PASES"]).font = { bold: true };
  ws.addRow([`${titulo} · al ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}`]);
  ws.addRow([]);
  const enc = ws.addRow(["UNIDAD", "PROPIETARIO", "ESTADO", "MOTIVO", "MESES DE ADEUDO", "SALDO MOROSIDAD", "SALDO FONDO DE RESERVA", "BLOQUEO DE FONDO DESDE"]);
  enc.font = { bold: true, color: { argb: "FFFFFFFF" } };
  enc.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  enc.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF132C4B" } }));
  for (const f of filas) {
    const motivos = [f.por_morosidad && "Morosidad", (f.por_fondo || f.fondo_desde) && "Fondo de reserva"].filter(Boolean).join(" y ");
    const estado = f.por_morosidad || f.por_fondo ? "Bloqueada" : "Próxima a bloquearse";
    ws.addRow([f.unidad, f.propietario ?? "", estado, motivos, f.por_morosidad ? f.meses_adeudo : "", f.por_morosidad ? f.saldo_morosidad : "", f.fondo_desde ? f.saldo_fondo : "", f.fondo_desde ? fechaMx(f.fondo_desde) : ""]);
  }
  const tot = ws.addRow(["TOTAL", `${filas.length} unidades`, "", "", "", filas.reduce((s, f) => s + (f.por_morosidad ? f.saldo_morosidad : 0), 0), filas.reduce((s, f) => s + (f.fondo_desde ? f.saldo_fondo : 0), 0), ""]);
  tot.font = { bold: true };
  [6, 7].forEach((c) => (ws.getColumn(c).numFmt = NUM));
  ws.columns.forEach((c, i) => (c.width = [9, 34, 20, 28, 12, 16, 18, 16][i]));

  const buf = await wb.xlsx.writeBuffer();
  const nombre = `Unidades bloqueadas ${condominio.nombre}.xlsx`.replace(/[^\w .-]/g, "");
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
