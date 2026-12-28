import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { libroCartera } from "@/lib/excel-cartera";
import { descargarExcel } from "@/lib/excel-marca";
import { cargarMarca } from "@/lib/logo";
import { cargarRecuperacion } from "@/lib/recuperacion-cartera";

/** Excel de recuperación de cartera de un mes (?mes=AAAA-MM). Solo administrador y contador: lleva nombres y adeudos. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio, rol } = await contextoRol(["administrador", "contador"]);
  const mes = request.nextUrl.searchParams.get("mes");
  const r = await cargarRecuperacion(supabase, condominioId, mes, rol === "administrador");
  if (!r) return new Response("Todavía no hay un mes completo de cobranza en Condomia.", { status: 404 });
  if (mes && mes !== r.mes) return new Response("Mes inválido", { status: 400 });
  return descargarExcel(await libroCartera(r, await cargarMarca(condominio)), `Recuperación de cartera ${condominio.nombre} ${r.mes}.xlsx`);
}
