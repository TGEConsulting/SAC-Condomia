import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { EncabezadoDocumento } from "@/app/encabezado-documento";
import { BotonImprimir } from "../../../qr";

export const metadata = { title: "Acta de asamblea · Administración" };

/** Resumen imprimible de la asamblea: asistencia, quórum y resultados de cada votación. */
export default async function ActaResumen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data: a } = await supabase.from("asambleas").select("*").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!a) notFound();
  const [{ data: puntos }, { data: asistencia }, { count: totalUnidades }] = await Promise.all([
    supabase.from("asamblea_puntos").select("*").eq("asamblea_id", id).order("orden"),
    supabase.from("asamblea_asistencia").select("unidad, asistente, presencial").eq("asamblea_id", id),
    supabase.from("unidades").select("numero", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("activa", true),
  ]);
  const ids = (puntos ?? []).map((p) => p.id);
  const { data: votos } = ids.length ? await supabase.from("asamblea_votos").select("punto_id, voto").in("punto_id", ids) : { data: [] };
  const presentes = (asistencia ?? []).slice().sort((x, y) => x.unidad.localeCompare(y.unidad, "es", { numeric: true }));
  const total = totalUnidades ?? 0;
  const quorum = total ? Math.round((presentes.length / total) * 1000) / 10 : 0;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BotonImprimir className="min-h-11 border-2 border-navy bg-surface px-3 text-sm font-extrabold" />
      </div>
      <article className="papel rounded-xl border border-line p-4 sm:p-8">
      <EncabezadoDocumento condominio={condominio} titulo={`Asamblea ${a.tipo}: ${a.titulo}`} nota={`${fechaHora(a.fecha)}${a.lugar ? ` · ${a.lugar}` : ""}`} />
      <dl className="mb-6 grid grid-cols-3 gap-2">
        {([["Unidades presentes", `${presentes.length} de ${total}`], ["Asistencia", `${quorum} %`], ["Quórum requerido", `${Number(a.quorum_pct)} %`]] as const).map(([k, v]) => (
          <div key={k} className="rounded-r-lg border border-l-4 border-line border-l-[#1d6fa5] px-3 py-2">
            <dt className="text-xs font-semibold text-mute">{k}</dt>
            <dd className="text-lg font-extrabold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mb-6">{quorum >= Number(a.quorum_pct) ? "Hubo quórum." : "No hubo quórum."}</p>
      <h2 className="mb-2 text-xl">Orden del día y acuerdos</h2>
      <ol className="mb-6 space-y-3">
        {(puntos ?? []).map((p) => {
          const v = (votos ?? []).filter((x) => x.punto_id === p.id);
          const n = (t: string) => v.filter((x) => x.voto === t).length;
          return (
            <li key={p.id} className="break-inside-avoid border-b border-line pb-2">
              <p className="font-extrabold">
                {p.orden}. {p.titulo}
              </p>
              {p.descripcion && <p className="text-sm text-mute">{p.descripcion}</p>}
              {p.votacion && (
                <p className="text-sm">
                  Votos: {n("favor")} a favor, {n("contra")} en contra, {n("abstencion")} abstenciones. <strong>{p.resultado ?? "Votación sin cerrar"}</strong>.
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <h2 className="mb-2 text-xl">Unidades presentes</h2>
      <p className="text-sm">{presentes.map((x) => `${x.unidad}${x.asistente ? ` (${x.asistente})` : ""}`).join(" · ") || "Sin asistentes registrados."}</p>
      </article>
    </div>
  );
}
