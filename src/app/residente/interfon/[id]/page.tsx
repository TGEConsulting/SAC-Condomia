import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, MARGEN_TARDE_MS, type Llamada } from "@/lib/interfon";
import { vozActiva } from "@/lib/voz";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa } from "@/app/interfon/datos";
import { EncabezadoInterfon } from "@/app/interfon/encabezado";
import { Refrescar } from "@/app/interfon/refrescar";
import { enviarAudioDesdeCasa, enviarDesdeCasa, leerEnCasa } from "../acciones";
import { EnPantalla } from "../en-pantalla";
import { ResponderLlamada } from "../responder";

export const metadata = { title: "Llamada de la caseta · Residente" };

/** Aquí llega el toque en la notificación. */
export default async function LlamadaResidente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio, unidad } = await contextoRol(["residente"]);
  // Además de las reglas de la base, solo la casa con la que se entró: quien administra o vigila no responde desde aquí.
  const { data } = unidad
    ? await supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("id", id).eq("condominio_id", condominioId).eq("unidad", unidad).maybeSingle()
    : { data: null };
  if (!data || !unidad) redirect("/residente/interfon");
  const l = data as Llamada;
  const abierta = !l.regla_usada_en && (l.estado === "llamando" || l.estado === "sin_respuesta") && ahoraMs() < Date.parse(l.expira_en) + MARGEN_TARDE_MS;
  const ahora = ahoraMs();
  const sonando = abierta && l.estado === "llamando";
  return (
    <>
      <EncabezadoInterfon volver="/residente/interfon" etiquetaVolver="los mensajes con la caseta" titulo="Llaman de la caseta" subtitulo={fechaHora(l.creado_en)} />
      <EnPantalla key={l.id} id={l.id} intentos={l.intentos} />
      {/* Mientras se puede responder, se revisa seguido: si otra persona de la casa respondió o venció, los botones cambian solos. */}
      <Refrescar activo={abierta} />
      {/* La clave no lleva el estado: al autorizar, la conversación sigue en la misma pantalla. */}
      <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(19_44_75/0.12)]">
        <ResponderLlamada key={`${l.id}/${l.intentos}`} id={l.id} visitante={l.visitante} motivo={l.motivo} estado={l.estado} abierta={abierta} voz={vozActiva(condominio.modulos)} contestada={!!l.contestada_en} porRegla={!!l.regla_usada_en} restanteMs={sonando ? Math.max(0, Date.parse(l.expira_en) - ahora) : undefined} />
        {!abierta && <p className="mt-3 text-sm text-mute">{l.visitante}</p>}
      </section>
      <ChatCaseta condominioId={condominioId} unidad={unidad} lado="casa" iniciales={await mensajesDeCasa(supabase, condominioId, unidad)} enviar={enviarDesdeCasa} enviarAudio={enviarAudioDesdeCasa} leer={leerEnCasa} />
    </>
  );
}
