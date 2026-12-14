import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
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
        <Link href={`/admin/asambleas/${id}`} className="inline-flex min-h-11 items-center text-sm underline">
          ← Asamblea
        </Link>
        <BotonImprimir className="min-h-11 border-2 border-navy bg-surface px-3 text-sm font-extrabold" />
      </div>
      {condominio.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={condominio.logo_url} alt="" className="mb-2 max-h-16 max-w-[220px] object-contain" />
      )}
      <p className="text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
      <h1 className="mb-1 text-3xl">Asamblea {a.tipo}: {a.titulo}</h1>
      <p className="mb-4 text-sm text-mute">
        {fechaHora(a.fecha)}
        {a.lugar ? ` · ${a.lugar}` : ""}
      </p>
      <p className="mb-6">
        Asistieron <strong>{presentes.length}</strong> de <strong>{total}</strong> unidades ({quorum} %); el quórum requerido era de {Number(a.quorum_pct)} %:{" "}
        <strong>{quorum >= Number(a.quorum_pct) ? "hubo quórum" : "no hubo quórum"}</strong>.
      </p>

      <h2 className="mb-2 text-xl">Orden del día y acuerdos</h2>
      <ol className="mb-6 space-y-3">
        {(puntos ?? []).map((p) => {
          const v = (votos ?? []).filter((x) => x.punto_id === p.id);
          const n = (t: string) => v.filter((x) => x.voto === t).length;
          return (
            <li key={p.id} className="border-b border-line pb-2">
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
    </div>
  );
}
