import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, MARGEN_TARDE_MS, type Llamada } from "@/lib/interfon";
import { vozActiva } from "@/lib/voz";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa } from "@/app/interfon/datos";
import { Regreso } from "../../regreso";
import { Tarjeta } from "../../tarjeta";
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
  return (
    <>
      <Regreso href="/residente/interfon">Caseta</Regreso>
      <EnPantalla key={l.id} id={l.id} intentos={l.intentos} />
      <Tarjeta titulo="Llaman de la caseta" principal>
        <ResponderLlamada key={`${l.id}/${l.intentos}/${l.estado}/${l.regla_usada_en ?? ""}`} id={l.id} visitante={l.visitante} motivo={l.motivo} estado={l.estado} abierta={abierta} voz={vozActiva(condominio.modulos)} contestada={!!l.contestada_en} porRegla={!!l.regla_usada_en} />
        <p className="mt-3 text-sm text-mute">{abierta ? "" : `${l.visitante} · `}{fechaHora(l.creado_en)}</p>
      </Tarjeta>
      <ChatCaseta condominioId={condominioId} unidad={unidad} lado="casa" iniciales={await mensajesDeCasa(supabase, condominioId, unidad)} enviar={enviarDesdeCasa} enviarAudio={enviarAudioDesdeCasa} leer={leerEnCasa} />
    </>
  );
}
