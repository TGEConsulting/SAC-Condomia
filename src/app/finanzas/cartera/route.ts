import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { libroCartera, libroCarteraAnual } from "@/lib/excel-cartera";
import { descargarExcel } from "@/lib/excel-marca";
import { cargarMarca } from "@/lib/logo";
import { cargarRecuperacion, cargarRecuperacionAnual } from "@/lib/recuperacion-cartera";

/** Excel de recuperación de cartera de un mes (?mes=AAAA-MM) o de un año (?anio=AAAA). Solo administrador y contador: lleva nombres y adeudos. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio, rol } = await contextoRol(["administrador", "contador"]);
  const anio = request.nextUrl.searchParams.get("anio");
  if (anio) {
    const a = await cargarRecuperacionAnual(supabase, condominioId, anio, rol === "administrador");
    if (!a) return new Response("Todavía no hay un mes completo de cobranza en Condomia.", { status: 404 });
    if (anio !== a.anio) return new Response("Año inválido", { status: 400 });
    return descargarExcel(await libroCarteraAnual(a, await cargarMarca(condominio)), `Recuperación de cartera anual ${condominio.nombre} ${a.anio}.xlsx`);
  }
  const mes = request.nextUrl.searchParams.get("mes");
  const r = await cargarRecuperacion(supabase, condominioId, mes, rol === "administrador");
  if (!r) return new Response("Todavía no hay un mes completo de cobranza en Condomia.", { status: 404 });
  if (mes && mes !== r.mes) return new Response("Mes inválido", { status: 400 });
  return descargarExcel(await libroCartera(r, await cargarMarca(condominio)), `Recuperación de cartera ${condominio.nombre} ${r.mes}.xlsx`);
}
