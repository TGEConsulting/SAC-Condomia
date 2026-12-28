import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { libroInforme } from "@/lib/excel-informe";
import { descargarExcel } from "@/lib/excel-marca";
import { cargarInforme, mesesInforme, mesValido } from "@/lib/informe-residentes";
import { cargarMarca } from "@/lib/logo";

/** Excel del informe mensual a residentes: ?mes=AAAA-MM y ?casas=no para dejar la morosidad solo en totales. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador"]);
  const mes = request.nextUrl.searchParams.get("mes");
  if (!mesValido(mes) || !mesesInforme().includes(mes)) return new Response("Mes inválido", { status: 400 });
  const [r, marca] = await Promise.all([cargarInforme(supabase, condominioId, mes), cargarMarca(condominio)]);
  const libro = await libroInforme(r, marca, request.nextUrl.searchParams.get("casas") !== "no");
  return descargarExcel(libro, `Informe a residentes ${condominio.nombre} ${mes}.xlsx`);
}
