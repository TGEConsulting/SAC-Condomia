import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs } from "@/lib/fechas";
import { moduloActivo } from "@/lib/modulos";
import { COLUMNAS_LLAMADA, instruccionCaseta, MOTIVOS, type Llamada } from "@/lib/interfon";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa, reglaDeLlamada } from "@/app/interfon/datos";
import { Regreso } from "../../../regreso";
import { enviarDesdeCaseta, leerEnCaseta } from "../../acciones";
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
  // «Recibir en caseta» solo se registra como entrega, nunca como entrada.
  const seRegistra = vigente.regla !== "caseta" || registro?.href.startsWith("/vigilante/paquetes");
  const sinRespuesta = {
    texto: regla.texto,
    registro: regla.registro && registro && seRegistra ? { href: registro.href.replace("?llamada=", "?sin_respuesta="), texto: regla.registro } : null,
  };
  return (
    <>
      <Regreso href="/vigilante/interfon">Llamar a una casa</Regreso>
      <h1 className="text-2xl">Casa {l.unidad}</h1>
      <p className="font-semibold [overflow-wrap:anywhere]">{l.visitante} · {MOTIVOS[l.motivo]}</p>
      <EsperaRespuesta key={l.id} inicial={l} ahoraServidor={ahoraMs()} registro={registro} sinRespuesta={sinRespuesta} />
      <ChatCaseta condominioId={condominioId} unidad={l.unidad} lado="caseta" recibeEnCaseta={moduloActivo(condominio.modulos, "recibir_en_caseta")} iniciales={await mensajesDeCasa(supabase, condominioId, l.unidad)} enviar={enviarDesdeCaseta} leer={leerEnCaseta} />
    </>
  );
}
