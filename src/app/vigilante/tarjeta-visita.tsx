import { FotoInput } from "@/app/foto-input";
import { BotonEnvio } from "@/app/admin/componentes";
import { registrarEntrada } from "./acciones";
import { Renglon } from "@/app/renglon";

export const TIPO_VISITA: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

export type Visita = { id: string; visitante: string; unidad: string | null; tipo: string; horario: string | null; vehiculo: string | null; fecha: string; estado: string; codigo: string; fecha_hasta?: string | null };

function Entrada({ v, condominioId, volver }: { v: Visita; condominioId: string; volver: string }) {
  return (
    <form action={registrarEntrada.bind(null, v.id)} className="space-y-2">
      <input type="hidden" name="volver" value={volver} />
      <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa (opcional)" />
      <BotonEnvio className="min-h-12 w-full touch-manipulation rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">
        Registrar entrada<span className="sr-only"> de {v.visitante}</span>
      </BotonEnvio>
    </form>
  );
}

function Detalles({ v }: { v: Visita }) {
  return (
    <>
      {v.fecha_hasta && <p className="text-sm">Pase recurrente: del {v.fecha.split("-").reverse().join("/")} al {v.fecha_hasta.split("-").reverse().join("/")}</p>}
      {v.horario && <p className="text-sm">Horario: {v.horario}</p>}
      {v.vehiculo && <p className="text-sm">Vehículo: {v.vehiculo}</p>}
    </>
  );
}

/** Visita esperada en un renglón: nombre y unidad a la vista; al tocarlo aparecen sus datos y «Registrar entrada». Va dentro de <Renglones>. */
export function RenglonVisita({ v, condominioId, abierto }: { v: Visita; condominioId: string; abierto?: boolean }) {
  return (
    <Renglon abierto={abierto} titulo={v.visitante} detalle={`Unidad ${v.unidad ?? "—"} · ${TIPO_VISITA[v.tipo] ?? v.tipo}`} estado={<span className="font-mono text-xs text-mute">{v.codigo}</span>}>
      <div className="space-y-2">
        <Detalles v={v} />
        <Entrada v={v} condominioId={condominioId} volver="/vigilante/visitas" />
      </div>
    </Renglon>
  );
}

/** Tarjeta de una visita con su botón de entrada y la foto opcional de la placa. `volver` es la pantalla a la que regresa tras registrar. */
export function TarjetaVisita({ v, condominioId, volver, motivo, destacada }: { v: Visita; condominioId: string; volver: "/vigilante/validar"; motivo?: string | null; destacada?: boolean }) {
  return (
    <section data-fila className={`space-y-2 rounded-xl border bg-surface p-4 ${destacada ? "border-navy shadow-[0_6px_16px_rgb(19_44_75/0.15)]" : "border-line"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold">{v.visitante}</p>
          <p className="text-sm">
            Unidad {v.unidad ?? "—"} · {TIPO_VISITA[v.tipo] ?? v.tipo}
          </p>
        </div>
        <span className="font-mono text-xs text-mute">{v.codigo}</span>
      </div>
      <Detalles v={v} />
      {motivo ? (
        <p className="font-semibold text-red">{motivo}</p>
      ) : (
        <Entrada v={v} condominioId={condominioId} volver={volver} />
      )}
    </section>
  );
}
