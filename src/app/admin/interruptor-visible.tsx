"use client";

import { useRef } from "react";
import { cambiarVisibilidad } from "./cuestionarios-acciones";

/** Casilla que muestra u oculta la encuesta a los residentes (app, enlace público y QR). Se guarda al marcarla. */
export function InterruptorVisible({ id, visible }: { id: string; visible: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={cambiarVisibilidad.bind(null, id)}>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 border-2 border-navy bg-surface px-3 text-sm font-extrabold">
        <input name="visible" type="checkbox" defaultChecked={visible} onChange={() => form.current?.requestSubmit()} className="size-4" />
        Visible a los residentes
      </label>
    </form>
  );
}
