import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, estadoVisible, MARGEN_TARDE_MS, puedeLlamarCaseta, type Llamada } from "@/lib/interfon";
import { vozActiva } from "@/lib/voz";
import { ChatCaseta } from "@/app/interfon/chat";
import { devolucionesDe, mensajesDeCasa } from "@/app/interfon/datos";
import { EncabezadoInterfon } from "@/app/interfon/encabezado";
import { Refrescar } from "@/app/interfon/refrescar";
import { enviarAudioDesdeCasa, enviarDesdeCasa, leerEnCasa } from "../acciones";
import { cargarBloqueo, estaBloqueada } from "../../bloqueo";
import { EnPantalla } from "../en-pantalla";
import { LlamarCaseta } from "../llamar-caseta";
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
  const ahora = ahoraMs();
  const abierta = !l.regla_usada_en && (l.estado === "llamando" || l.estado === "sin_respuesta") && ahora < Date.parse(l.expira_en) + MARGEN_TARDE_MS;
  const sonando = abierta && l.estado === "llamando";
  const conVoz = vozActiva(condominio.modulos);
  // La casa puede llamar a la caseta por esta visita, o lo está haciendo en este momento.
  const devoluciones = conVoz ? await devolucionesDe(supabase, [l.id]) : [];
  const enCurso = !!devoluciones[0] && Date.parse(devoluciones[0].expira_en) > ahora && (devoluciones[0].estado === "llamando" || devoluciones[0].estado === "contestada");
  const llamable = conVoz && (enCurso || (puedeLlamarCaseta(l, ahora) && !estaBloqueada(await cargarBloqueo(supabase, condominioId, unidad))));
  // Ya no suena: hablar es llamar a la caseta, y aquí solo quedan los botones.
  const vencida = estadoVisible(l, ahora) !== "llamando";
  const respuesta = (
    <>
      {/* La clave no lleva el estado: al autorizar, la conversación sigue en la misma pantalla. */}
      <ResponderLlamada key={`${l.id}/${l.intentos}`} id={l.id} visitante={l.visitante} motivo={l.motivo} estado={l.estado} abierta={abierta} voz={conVoz} vencida={vencida} llamable={llamable} contestada={!!l.contestada_en} porRegla={!!l.regla_usada_en} restanteMs={sonando ? Math.max(0, Date.parse(l.expira_en) - ahora) : undefined} />
      {!abierta && <p className="mt-3 text-sm text-mute">{l.visitante}</p>}
    </>
  );
  return (
    <>
      <EncabezadoInterfon volver="/residente/interfon" etiquetaVolver="los mensajes con la caseta" titulo="Llaman de la caseta" subtitulo={fechaHora(l.creado_en)} />
      <EnPantalla key={l.id} id={l.id} intentos={l.intentos} />
      {/* Mientras se puede responder, se revisa seguido: si otra persona de la casa respondió o venció, los botones cambian solos. */}
      <Refrescar activo={abierta} />
      <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(19_44_75/0.12)]">
        {llamable ? (
          <LlamarCaseta
            key={l.id}
            llamada={{ id: l.id, visitante: l.visitante, motivo: l.motivo, expira_en: l.expira_en, dijoNo: l.estado === "no_autorizada" }}
            inicial={devoluciones[0] ?? null}
            hechas={devoluciones.length}
            ahoraServidor={ahora}
          >
            {respuesta}
          </LlamarCaseta>
        ) : (
          respuesta
        )}
      </section>
      <ChatCaseta condominioId={condominioId} unidad={unidad} lado="casa" iniciales={await mensajesDeCasa(supabase, condominioId, unidad)} enviar={enviarDesdeCasa} enviarAudio={enviarAudioDesdeCasa} leer={leerEnCasa} />
    </>
  );
}
