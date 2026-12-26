import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { ChatCaseta } from "@/app/interfon/chat";
import { mensajesDeCasa } from "@/app/interfon/datos";
import { Regreso } from "../regreso";
import { Tarjeta } from "../tarjeta";
import { enviarAudioDesdeCasa, enviarDesdeCasa, leerEnCasa } from "./acciones";

export const metadata = { title: "Caseta · Residente" };

/** El chat con la caseta ocupa toda la pantalla, como en WhatsApp. Las llamadas, los avisos y las reglas van en su propia página. */
export default async function Caseta() {
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) {
    return (
      <>
        <Regreso href="/residente">Inicio</Regreso>
        <Tarjeta titulo="Caseta" principal>
          <p className="text-mute">Tu cuenta no tiene una casa asignada. Pide a la administración que la agregue.</p>
        </Tarjeta>
      </>
    );
  }
  return (
    <ChatCaseta
      condominioId={condominioId}
      unidad={unidad}
      lado="casa"
      iniciales={await mensajesDeCasa(supabase, condominioId, unidad)}
      enviar={enviarDesdeCasa} enviarAudio={enviarAudioDesdeCasa}
      leer={leerEnCasa}
      pantalla={{
        volver: "/residente",
        titulo: "Caseta",
        subtitulo: `Vigilancia · Casa ${unidad}`,
        accion: { href: "/residente/interfon/llamadas", etiqueta: "Llamadas, avisos y reglas de la caseta", tipo: "historial" },
      }}
      arriba={
        <Link
          href="/residente/interfon/llamadas"
          className="mx-auto my-2 flex min-h-11 max-w-md touch-manipulation items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-navy active:bg-track"
        >
          <span>
            <span className="block font-extrabold">Llamadas, avisos y «Si nadie contesta»</span>
            <span className="block text-mute">Enciende los avisos para que te suene cuando llamen de la caseta.</span>
          </span>
          <ChevronRight size={18} aria-hidden className="shrink-0" />
        </Link>
      }
    />
  );
}
