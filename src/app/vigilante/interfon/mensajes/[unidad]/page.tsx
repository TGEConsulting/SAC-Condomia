import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa } from "@/app/interfon/datos";
import { Regreso } from "../../../regreso";
import { enviarDesdeCaseta, leerEnCaseta } from "../../acciones";

export const metadata = { title: "Mensajes con la casa · Vigilancia" };

export default async function MensajesCasa({ params }: { params: Promise<{ unidad: string }> }) {
  const unidad = decodeURIComponent((await params).unidad);
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const { data: casas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((casas ?? []) as string[]).map(String).includes(unidad)) redirect(`/vigilante/interfon?error=${encodeURIComponent("Esa casa no existe en este condominio.")}`);
  return (
    <>
      <Regreso href="/vigilante/interfon">Llamar a una casa</Regreso>
      <h1 className="text-2xl">Casa {unidad}</h1>
      <ChatCaseta condominioId={condominioId} unidad={unidad} lado="caseta" recibeEnCaseta={moduloActivo(condominio.modulos, "recibir_en_caseta")} iniciales={await mensajesDeCasa(supabase, condominioId, unidad)} enviar={enviarDesdeCaseta} leer={leerEnCaseta} />
      <p className="text-xs text-mute">Un mensaje no autoriza una entrada. Para eso, llama a la casa y espera su respuesta.</p>
    </>
  );
}
