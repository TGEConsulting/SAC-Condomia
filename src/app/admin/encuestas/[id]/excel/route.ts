import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import type { Estructura } from "@/lib/cuestionarios";
import { construirLibroEncuesta, fusionarRespuestas, type FilaRespuesta } from "@/lib/excel-encuesta";

/**
 * Excel de resultados de una encuesta: panel con indicadores y gráficas, indicadores por proyecto, resumen, participación,
 * respuestas y comentarios. Si la encuesta tiene complementos publicados, sus respuestas se integran al reporte.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite"]);
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) return new Response("No encontrada", { status: 404 });
  const [{ data }, { data: unidades }, { data: complementos }] = await Promise.all([
    supabase.from("cuestionario_respuestas").select("unidad, creado_en, respuestas, origen").eq("cuestionario_id", id).order("creado_en"),
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("activa", true),
    supabase.from("cuestionarios").select("id, titulo").eq("complementa_a", id).eq("condominio_id", condominioId).eq("borrador", false),
  ]);
  let filas = (data ?? []) as FilaRespuesta[];
  const titulosComplemento: string[] = [];
  for (const comp of complementos ?? []) {
    const { data: extra } = await supabase.from("cuestionario_respuestas").select("unidad, creado_en, respuestas, origen").eq("cuestionario_id", comp.id).order("creado_en");
    filas = fusionarRespuestas(filas, (extra ?? []) as FilaRespuesta[]);
    titulosComplemento.push(`${comp.titulo} (${extra?.length ?? 0})`);
  }
  const buf = await construirLibroEncuesta({
    titulo: c.titulo,
    condominio: condominio.nombre,
    estructura: c.estructura as Estructura,
    filas,
    unidades: (unidades ?? []).map((u) => String(u.numero)),
    complementos: titulosComplemento,
  });
  const nombre = `Encuesta ${condominio.nombre}.xlsx`.replace(/[^\w .-]/g, "");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
