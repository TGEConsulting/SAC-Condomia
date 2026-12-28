import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs } from "@/lib/fechas";
import { moduloActivo } from "@/lib/modulos";
import { COLUMNAS_LLAMADA, instruccionCaseta, MOTIVOS, ordenarAvisadas, type EntregaAvisada, type Llamada } from "@/lib/interfon";
import { vozActiva } from "@/lib/voz";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa, reglaDeLlamada } from "@/app/interfon/datos";
import { EncabezadoInterfon } from "@/app/interfon/encabezado";
import { enviarAudioDesdeCaseta, enviarDesdeCaseta, leerEnCaseta } from "../../acciones";
import { EsperaRespuesta } from "./espera";

export const metadata = { title: "Llamada a la casa · Vigilancia" };

export default async function LlamadaCaseta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const { data } = await supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!data) redirect(`/vigilante/interfon?error=${encodeURIComponent("No se encontró esa llamada.")}`);
  const l = data as Llamada;
  // Con la autorización, el registro de siempre se abre ya con la casa y el nombre.
  const registro =
    l.motivo === "entrega" && moduloActivo(condominio.modulos, "paqueteria")
      ? { href: `/vigilante/paquetes?llamada=${l.id}`, texto: "Registrar la entrega" }
      : moduloActivo(condominio.modulos, "visitas")
        ? { href: `/vigilante/sin-qr?llamada=${l.id}`, texto: "Registrar la entrada" }
        : null;
  // Si nadie contesta, manda la regla que dejó la casa; si no eligió, no se deja pasar.
  const vigente = await reglaDeLlamada(supabase, l.id);
  const regla = instruccionCaseta(vigente, l.motivo);
  const sinRespuesta = {
    texto: regla.texto,
    avisar: regla.avisar === true,
    registro: regla.registro && registro ? { href: registro.href.replace("?llamada=", "?sin_respuesta="), texto: regla.registro } : null,
  };
  // La llamada no dice de qué entrega se trata: se muestran las que esta casa avisó con «Llamar cuando llegue» y el vigilante elige.
  const avisadas =
    l.motivo === "entrega" && moduloActivo(condominio.modulos, "paqueteria")
      ? await supabase
          .from("paquetes")
          .select("id, mensajeria, guia, fecha_estimada")
          .eq("condominio_id", condominioId)
          .eq("unidad", l.unidad)
          .eq("origen", "aviso")
          .eq("estado", "esperado")
          .eq("modo", "llamar")
          .order("creado_en", { ascending: false })
          .limit(20)
      : null;
  return (
    <>
      <EncabezadoInterfon volver="/vigilante/interfon?ver=llamadas" etiquetaVolver="las llamadas" titulo={`Casa ${l.unidad}`} subtitulo={`${l.visitante} · ${MOTIVOS[l.motivo]}`} />
      <EsperaRespuesta key={l.id} inicial={l} ahoraServidor={ahoraMs()} registro={registro} sinRespuesta={sinRespuesta} bloqueada={vigente.bloqueada} avisadas={ordenarAvisadas((avisadas?.data ?? []) as EntregaAvisada[], l.visitante)} falloAvisadas={!!avisadas?.error} voz={vozActiva(condominio.modulos)} />
      <ChatCaseta condominioId={condominioId} unidad={l.unidad} lado="caseta" iniciales={await mensajesDeCasa(supabase, condominioId, l.unidad)} enviar={enviarDesdeCaseta} enviarAudio={enviarAudioDesdeCaseta} leer={leerEnCaseta} />
    </>
  );
}
