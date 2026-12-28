import { contextoRol } from "@/lib/contexto";
import { ahoraMs } from "@/lib/fechas";
import { vozActiva } from "@/lib/voz";
import { ChatCaseta } from "@/app/interfon/chat";
import { llamadaPorDevolver, mensajesDeCasa } from "@/app/interfon/datos";
import { AvisoSinLlamadas, cargarBloqueo, estaBloqueada } from "../bloqueo";
import { Regreso } from "../regreso";
import { Tarjeta } from "../tarjeta";
import { enviarAudioDesdeCasa, enviarDesdeCasa, leerEnCasa } from "./acciones";
import { AvisoActivar } from "./aviso-activar";
import { DevolverLlamada } from "./llamar-caseta";

export const metadata = { title: "Caseta · Residente" };

/** El chat con la caseta ocupa toda la pantalla, como en WhatsApp. Las llamadas, los avisos y las reglas van en su propia página;
 *  mientras los avisos estén apagados, una franja fija lo recuerda bajo el encabezado. */
export default async function Caseta() {
  const { supabase, condominio, condominioId, unidad } = await contextoRol(["residente"]);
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
  const [mensajes, bloqueo, pendiente] = await Promise.all([
    mensajesDeCasa(supabase, condominioId, unidad),
    cargarBloqueo(supabase, condominioId, unidad),
    vozActiva(condominio.modulos) ? llamadaPorDevolver(supabase, condominioId, unidad) : null,
  ]);
  return (
    <ChatCaseta
      condominioId={condominioId}
      unidad={unidad}
      lado="casa"
      iniciales={mensajes}
      enviar={enviarDesdeCasa} enviarAudio={enviarAudioDesdeCasa}
      leer={leerEnCasa}
      pantalla={{
        volver: "/residente",
        titulo: "Caseta",
        subtitulo: `Vigilancia · Casa ${unidad}`,
        accion: { href: "/residente/interfon/llamadas", etiqueta: "Llamadas, avisos y reglas de la caseta", texto: "Llamadas", tipo: "historial" },
      }}
      franja={
        estaBloqueada(bloqueo) ? (
          <AvisoSinLlamadas franja />
        ) : (
          <>
            {pendiente && <DevolverLlamada key={pendiente.id} franja ahoraServidor={ahoraMs()} llamada={{ id: pendiente.id, visitante: pendiente.visitante, creado_en: pendiente.creado_en, expira_en: pendiente.expira_en, dijoNo: pendiente.estado === "no_autorizada" }} />}
            <AvisoActivar />
          </>
        )
      }
    />
  );
}
