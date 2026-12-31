import { notFound } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { videoActivo } from "@/lib/asamblea-video";
import { VOTO } from "@/lib/asambleas";
import { Etiqueta } from "@/app/admin/ui";
import { Sala } from "@/app/asamblea/sala";
import { Boleta } from "@/app/asamblea/votacion";
import { votarEnSala } from "../../../asambleas-acciones";

export const metadata = { title: "Videoconferencia · Residente" };

/** La Asamblea por video de una casa: ver, oír, pedir la palabra y votar sin salir de la llamada. */
export default async function SalaResidente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio, unidad } = await contextoRol(["residente"]);
  const { data: a } = await supabase.from("asambleas").select("id, titulo, estado, video, video_abierta_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!a || !unidad || !a.video || !videoActivo(condominio.modulos)) notFound();
  const [{ data: puntos }, { data: asiste }] = await Promise.all([
    supabase.from("asamblea_puntos").select("id, orden, titulo, descripcion, votacion, abierta, cerrado, resultado").eq("asamblea_id", id).order("orden"),
    supabase.from("asamblea_asistencia").select("unidad").eq("asamblea_id", id).eq("unidad", unidad).maybeSingle(),
  ]);
  const ids = (puntos ?? []).map((p) => p.id);
  const { data: votos } = ids.length ? await supabase.from("asamblea_votos").select("punto_id, voto").in("punto_id", ids).eq("unidad", unidad) : { data: [] };
  const mio = new Map((votos ?? []).map((v) => [v.punto_id as string, v.voto as string]));
  const enCurso = a.estado === "en_curso";
  const abiertos = enCurso ? (puntos ?? []).filter((p) => p.votacion && p.abierta && !p.cerrado) : [];

  return (
    <Sala asamblea={id} titulo={a.titulo} mesa={false} casa={unidad} abierta={!!a.video_abierta_en && (enCurso || a.estado === "programada")} volver={`/residente/asambleas?id=${id}`} cadaSegundos={45}>
      <div aria-live="polite" className="space-y-4">
        {abiertos.map((p) => (
          <section key={p.id} data-votacion={p.id} className="space-y-3 border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <Etiqueta tono="verde">Votación abierta</Etiqueta>
            <h2 className="text-lg font-extrabold">{p.orden}. {p.titulo}</h2>
            {p.descripcion && <p className="text-sm">{p.descripcion}</p>}
            {asiste ? <Boleta key={p.id} punto={p.id} voto={mio.get(p.id)} accion={votarEnSala.bind(null, id)} /> : <p className="text-sm font-semibold">Entra a la videoconferencia para que tu casa pueda votar.</p>}
          </section>
        ))}
        {abiertos.length === 0 && (
          <p className="rounded-lg border border-line bg-surface p-4 text-sm">
            {a.estado === "cerrada" ? "Esta Asamblea ya se cerró." : enCurso ? "No hay ninguna votación abierta. Cuando se abra una, aparece aquí sin salir de la videoconferencia." : "La Asamblea todavía no empieza."}
          </p>
        )}
      </div>
      <section className="rounded-lg border border-line bg-surface p-4">
        <h2 className="mb-2 font-extrabold">Orden del día</h2>
        <ol className="divide-y divide-line text-sm">
          {(puntos ?? []).map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-2">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {p.orden}. {p.titulo}
                {mio.has(p.id) && <span className="block text-mute">Tu casa votó: {VOTO[mio.get(p.id)!].toLowerCase()}</span>}
              </span>
              {p.votacion && p.cerrado && <Etiqueta tono={p.resultado === "Aprobado" ? "verde" : p.resultado === "Rechazado" ? "rojo" : "gris"}>{p.resultado}</Etiqueta>}
            </li>
          ))}
        </ol>
      </section>
    </Sala>
  );
}
