import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { videoActivo } from "@/lib/asamblea-video";
import { porcentaje, presentesDe } from "@/lib/asambleas";
import { Sala } from "@/app/asamblea/sala";
import { BotonSala } from "@/app/asamblea/votacion";
import { Etiqueta } from "../../../ui";
import { iniciarEnSala, moverVotacionEnSala } from "../../../asambleas-acciones";

export const metadata = { title: "Videoconferencia · Administración" };

/** La Asamblea por video de la administración: dar la palabra, compartir pantalla y abrir y cerrar cada votación. */
export default async function SalaAdministracion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data: a } = await supabase.from("asambleas").select("id, titulo, estado, quorum_pct, video, video_abierta_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!a || !a.video || !videoActivo(condominio.modulos)) notFound();
  const [{ data: puntos }, { data: asistencia }, { count }] = await Promise.all([
    supabase.from("asamblea_puntos").select("id, orden, titulo, votacion, abierta, cerrado, resultado").eq("asamblea_id", id).order("orden"),
    supabase.from("asamblea_asistencia").select("unidad, presencial, conectada_en").eq("asamblea_id", id),
    supabase.from("unidades").select("numero", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("activa", true),
  ]);
  const ids = (puntos ?? []).filter((p) => p.votacion).map((p) => p.id);
  const { data: votos } = ids.length ? await supabase.from("asamblea_votos").select("punto_id, voto").in("punto_id", ids) : { data: [] };
  const presentes = presentesDe(asistencia, true).length;
  const pct = porcentaje(presentes, count ?? 0);
  const enCurso = a.estado === "en_curso";
  const votando = enCurso && (puntos ?? []).some((p) => p.votacion && p.abierta && !p.cerrado);

  return (
    <Sala asamblea={id} titulo={a.titulo} mesa abierta={!!a.video_abierta_en && (enCurso || a.estado === "programada")} volver={`/admin/asambleas/${id}`} cadaSegundos={votando ? 5 : 20}>
      <section className="space-y-3 rounded-lg border-2 border-navy bg-surface p-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">
            <strong className="text-2xl tabular-nums">{presentes}</strong> de {count ?? 0} casas presentes · <span className="whitespace-nowrap">{pct} %</span>
          </p>
          <Etiqueta tono={pct >= Number(a.quorum_pct) ? "verde" : "ambar"}>{pct >= Number(a.quorum_pct) ? "Hay quórum" : "Falta quórum"}</Etiqueta>
        </div>
        {a.estado === "programada" && <BotonSala principal accion={iniciarEnSala.bind(null, id)} valor="en_curso">Iniciar asamblea</BotonSala>}
      </section>
      <section className="space-y-3">
        <h2 className="font-extrabold">Votaciones</h2>
        {(puntos ?? []).filter((p) => p.votacion).map((p) => {
          const v = (votos ?? []).filter((x) => x.punto_id === p.id);
          const n = (t: string) => v.filter((x) => x.voto === t).length;
          return (
            <div key={p.id} data-punto={p.id} className={`space-y-2 rounded-lg border bg-surface p-3 text-sm ${p.abierta && !p.cerrado ? "border-2 border-navy" : "border-line"}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-extrabold [overflow-wrap:anywhere]">{p.orden}. {p.titulo}</p>
                <Etiqueta tono={p.cerrado ? "gris" : p.abierta ? "verde" : "ambar"}>{p.cerrado ? (p.resultado ?? "Cerrada") : p.abierta ? "Abierta" : "Por abrir"}</Etiqueta>
              </div>
              {(p.abierta || p.cerrado) && (
                <p>
                  A favor <strong>{n("favor")}</strong> · En contra <strong>{n("contra")}</strong> · Abstención <strong>{n("abstencion")}</strong> · votaron {v.length} de {presentes}
                </p>
              )}
              {enCurso && !p.cerrado && (p.abierta ? (
                <BotonSala accion={moverVotacionEnSala.bind(null, id, p.id)} valor="cerrar" mensaje="¿Cerrar la votación de este punto? El resultado se publica a los residentes.">Cerrar votación</BotonSala>
              ) : (
                <BotonSala principal accion={moverVotacionEnSala.bind(null, id, p.id)} valor="abrir">Abrir votación</BotonSala>
              ))}
            </div>
          );
        })}
        {ids.length === 0 && <p className="text-sm text-mute">Ningún punto del orden del día se vota.</p>}
        <a href={`/admin/asambleas/${id}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm underline">
          Asistencia y votos en persona (se abre aparte)
        </a>
      </section>
    </Sala>
  );
}
