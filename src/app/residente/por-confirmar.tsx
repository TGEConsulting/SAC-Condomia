import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { responderEntrega, responderVisita } from "./acciones";
import { Tarjeta } from "./tarjeta";

const BOTON = "min-h-11 w-full touch-manipulation border-2 border-navy px-2 font-extrabold active:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";

export type EntregaAbierta = { id: string; mensajeria: string | null; estado: string; llegada_en?: string | null; fecha_estimada?: string | null; creado_en?: string | null };
type VisitaDentro = { id: string; visitante: string; ingreso_en: string };

/** Los dos botones con los que la casa contesta si ya tiene una entrega. */
export function RespuestaEntrega({ entrega, volver }: { entrega: EntregaAbierta; volver: "/residente" | "/residente/visitas" }) {
  const nombre = entrega.mensajeria ?? "Entrega";
  return (
    <div className="grid grid-cols-2 gap-2">
      <form action={responderEntrega.bind(null, entrega.id, true, volver)}>
        <BotonEnvio className={`${BOTON} bg-green text-tinta-fija`} pendiente="Guardando…">
          Sí, la recibí<span className="sr-only">: {nombre}</span>
        </BotonEnvio>
      </form>
      <form action={responderEntrega.bind(null, entrega.id, false, volver)}>
        {entrega.estado === "recibido" ? (
          <BotonConfirmar mensaje="¿No tienes esta entrega? Se avisará a la administración para que la busque." etiqueta={`No la tengo: ${nombre}`} className={`${BOTON} bg-surface`}>
            No la tengo
          </BotonConfirmar>
        ) : (
          <BotonEnvio className={`${BOTON} bg-surface`} pendiente="Guardando…">
            Aún no llega<span className="sr-only">: {nombre}</span>
          </BotonEnvio>
        )}
      </form>
    </div>
  );
}

const cuando = (e: EntregaAbierta) =>
  e.estado === "recibido" ? (e.llegada_en ? `La caseta la registró el ${fechaHora(e.llegada_en)}` : "La caseta la registró") : `La esperabas el ${fechaCorta(e.fecha_estimada ? `${e.fecha_estimada}T12:00:00` : (e.creado_en ?? new Date().toISOString()))}`;

/** Preguntas abiertas para la casa: visitas sin salida y entregas sin confirmar. Si nadie contesta en 3 días, se cierran solas. */
export function PorConfirmar({ visitas, entregas, error }: { visitas: VisitaDentro[]; entregas: EntregaAbierta[]; error?: string }) {
  if (!visitas.length && !entregas.length && !error) return null;
  return (
    <Tarjeta id="por-confirmar" titulo="Por confirmar">
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      <p className="mb-3 text-sm text-mute">Tienes 3 días para contestar. Si nadie de tu casa contesta, se cierra sin confirmar.</p>
      <ul className="space-y-4">
        {visitas.map((v) => (
          <li key={v.id} className="space-y-2">
            <p className="font-extrabold [overflow-wrap:anywhere]">¿{v.visitante} sigue dentro?</p>
            <p className="text-sm text-mute">Entró el {fechaHora(v.ingreso_en)} y no se registró su salida.</p>
            <div className="grid grid-cols-2 gap-2">
              <form action={responderVisita.bind(null, v.id, true)}>
                <BotonEnvio className={`${BOTON} bg-green text-tinta-fija`} pendiente="Guardando…">
                  Ya salió<span className="sr-only">: {v.visitante}</span>
                </BotonEnvio>
              </form>
              <form action={responderVisita.bind(null, v.id, false)}>
                <BotonEnvio className={`${BOTON} bg-surface`} pendiente="Guardando…">
                  Sigue dentro<span className="sr-only">: {v.visitante}</span>
                </BotonEnvio>
              </form>
            </div>
          </li>
        ))}
        {entregas.map((e) => (
          <li key={e.id} className="space-y-2">
            <p className="font-extrabold [overflow-wrap:anywhere]">¿Recibiste tu entrega de {e.mensajeria ?? "paquetería"}?</p>
            <p className="text-sm text-mute">{cuando(e)}.</p>
            <RespuestaEntrega entrega={e} volver="/residente/visitas" />
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
