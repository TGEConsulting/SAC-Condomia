import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { construirLibro } from "@/lib/excel";
import { descargarExcel } from "@/lib/excel-marca";
import { cargarMarca } from "@/lib/logo";

/** Descarga el libro de Excel del año. Disponible para administrador y contador del condominio activo (el comité no descarga Excel). */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "contador"]);
  const crudo = Number(request.nextUrl.searchParams.get("anio"));
  const anio = Number.isInteger(crudo) && crudo >= 2020 && crudo <= 2100 ? crudo : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4));

  const libro = await construirLibro(supabase, condominioId, await cargarMarca(condominio), anio);
  return descargarExcel(libro, `Finanzas ${condominio.nombre} ${anio}.xlsx`);
}
