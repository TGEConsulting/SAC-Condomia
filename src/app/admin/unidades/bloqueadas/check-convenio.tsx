"use client";

import { useRef } from "react";
import { alternarConvenio } from "../../bloqueo-acciones";

/** Casilla de convenio de pago: al marcarla o quitarla se guarda al instante. */
export function CheckConvenio({ unidad, activo }: { unidad: string; activo: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={alternarConvenio.bind(null, unidad, !activo)}>
      <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
        <input type="checkbox" checked={activo} onChange={() => form.current?.requestSubmit()} aria-label={`Convenio de pago, unidad ${unidad}`} className="size-6 accent-[#8cc56f]" />
      </label>
    </form>
  );
}
