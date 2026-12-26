import { contextoRol } from "@/lib/contexto";
import { cargarMarca } from "@/lib/logo";
import { nombreArchivoIncidencias, reporteIncidenciasDocx, REPORTES_INCIDENCIAS, type OrigenIncidencia } from "@/lib/reporte-incidencias";

/** Descarga el reporte mensual de incidencias (Word) de un origen: residente, administracion o comite. */
export async function GET(request: Request, { params }: { params: Promise<{ origen: string }> }) {
  const { origen } = await params;
  if (!REPORTES_INCIDENCIAS.some((r) => r.origen === origen)) return new Response("No encontrado", { status: 404 });
  const mes = new URL(request.url).searchParams.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Mes no válido", { status: 400 });
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite"]);
  const buf = await reporteIncidenciasDocx(supabase, condominioId, await cargarMarca(condominio), `${mes}-01`, origen as OrigenIncidencia);
  const nombre = nombreArchivoIncidencias(origen as OrigenIncidencia, `${mes}-01`);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
