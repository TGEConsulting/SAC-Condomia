"use client";

import { useOptimistic, useTransition } from "react";
import { confirmar } from "@/app/confirmar";
import { alternarConvenio } from "../../bloqueo-acciones";

/** Casilla de convenio de pago: al marcarla o quitarla se guarda al instante. */
export function CheckConvenio({ unidad, activo, tipo = "morosidad" }: { unidad: string; activo: boolean; tipo?: "morosidad" | "fondo" }) {
  const [guardando, iniciar] = useTransition();
  // La casilla cambia al tocarla, sin esperar la respuesta del servidor.
  const [marcada, setMarcada] = useOptimistic(activo);
  const concepto = tipo === "fondo" ? "fondo de reserva" : "morosidad";
  async function alternar() {
    // Quitar un convenio vuelve a bloquear la unidad: se confirma, porque la casilla queda donde pasa el pulgar.
    if (activo && !(await confirmar(`¿Quitar el convenio de ${concepto} de la unidad ${unidad}? Vuelve a aplicar el bloqueo.`, { accion: "Quitar convenio" }))) return;
    iniciar(async () => {
      setMarcada(!activo);
      await alternarConvenio(unidad, tipo, !activo);
    });
  }
  return (
    <label className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center ${guardando ? "opacity-60" : ""}`}>
      <input type="checkbox" checked={marcada} disabled={guardando} aria-busy={guardando} onChange={alternar} aria-label={`Convenio de ${concepto}, unidad ${unidad}`} className="size-6 accent-green" />
    </label>
  );
}
