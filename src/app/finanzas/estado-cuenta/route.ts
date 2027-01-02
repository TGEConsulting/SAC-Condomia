import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { cargarEstadoCuenta } from "@/lib/estado-cuenta";
import { libroEstadoCuenta } from "@/lib/excel-estado-cuenta";
import { descargarExcel } from "@/lib/excel-marca";
import { cargarMarca } from "@/lib/logo";

/** Excel del estado de cuenta bancario de un mes (?cuenta=id|sin&mes=AAAA-MM). Solo administración y contador. */
export async function GET(request: NextRequest) {
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "contador"]);
  const p = request.nextUrl.searchParams;
  const e = await cargarEstadoCuenta(supabase, condominioId, p.get("cuenta"), p.get("mes"));
  if (!e) return new Response("Todavía no hay cuentas registradas.", { status: 404 });
  return descargarExcel(await libroEstadoCuenta(e, await cargarMarca(condominio)), `Estado de cuenta ${e.nombreCuenta} ${e.mes}.xlsx`);
}
