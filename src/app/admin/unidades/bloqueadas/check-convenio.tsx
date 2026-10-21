"use client";

import { useRef } from "react";
import { alternarConvenio } from "../../bloqueo-acciones";

/** Casilla de convenio de pago: al marcarla o quitarla se guarda al instante. */
export function CheckConvenio({ unidad, activo, tipo = "morosidad" }: { unidad: string; activo: boolean; tipo?: "morosidad" | "fondo" }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={alternarConvenio.bind(null, unidad, tipo, !activo)}>
      <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
        <input type="checkbox" checked={activo} onChange={() => form.current?.requestSubmit()} aria-label={`Convenio de ${tipo === "fondo" ? "fondo de reserva" : "morosidad"}, unidad ${unidad}`} className="size-6 accent-[#8cc56f]" />
      </label>
    </form>
  );
}
