import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ChatCaseta } from "@/app/interfon/chat";
import { casasBloqueadas, mensajesDeCasa } from "@/app/interfon/datos";
import { CASA_BLOQUEADA } from "@/lib/interfon";
import { enviarAudioDesdeCaseta, enviarDesdeCaseta, leerEnCaseta } from "../../acciones";

export const metadata = { title: "Mensajes con la casa · Vigilancia" };

/** Chat con una casa a pantalla completa. Un mensaje no autoriza una entrada: para eso está el botón de llamar. */
export default async function MensajesCasa({ params }: { params: Promise<{ unidad: string }> }) {
  const unidad = decodeURIComponent((await params).unidad);
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const { data: casas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((casas ?? []) as string[]).map(String).includes(unidad)) redirect(`/vigilante/interfon?error=${encodeURIComponent("Esa casa no existe en este condominio.")}`);
  const bloqueada = (await casasBloqueadas(supabase, condominioId)).includes(unidad);
  return (
    <ChatCaseta
      condominioId={condominioId}
      unidad={unidad}
      lado="caseta"
      iniciales={await mensajesDeCasa(supabase, condominioId, unidad)}
      enviar={enviarDesdeCaseta} enviarAudio={enviarAudioDesdeCaseta}
      leer={leerEnCaseta}
      pantalla={{
        volver: "/vigilante/interfon",
        titulo: `Casa ${unidad}`,
        subtitulo: bloqueada ? "En «Unidades bloqueadas»" : "Para autorizar una entrada, llama",
        // A una casa bloqueada no se le llama: en lugar del botón va la franja.
        accion: bloqueada ? undefined : { href: `/vigilante/interfon?${new URLSearchParams({ casa: unidad })}#llamar`, etiqueta: `Llamar a la casa ${unidad}`, texto: "Llamar", tipo: "llamar" },
      }}
      franja={bloqueada && <p role="status" className="bg-red-soft px-4 py-2 text-sm font-semibold">{CASA_BLOQUEADA}</p>}
    />
  );
}
