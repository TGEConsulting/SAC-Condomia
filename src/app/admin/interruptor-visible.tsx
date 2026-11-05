"use client";

import { useRef } from "react";
import { cambiarEnlace, cambiarVisibilidad } from "./cuestionarios-acciones";

function Casilla({ accion, nombre, activa, etiqueta }: { accion: (formData: FormData) => void | Promise<void>; nombre: string; activa: boolean; etiqueta: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={accion}>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 border-2 border-navy bg-surface px-3 text-sm font-extrabold">
        <input name={nombre} type="checkbox" defaultChecked={activa} onChange={() => form.current?.requestSubmit()} className="size-4" />
        {etiqueta}
      </label>
    </form>
  );
}

/** Muestra u oculta la encuesta en la app de los residentes (y avisa una sola vez al mostrarla). Se guarda al marcarla. */
export function InterruptorVisible({ id, visible }: { id: string; visible: boolean }) {
  return <Casilla accion={cambiarVisibilidad.bind(null, id)} nombre="visible" activa={visible} etiqueta="Visible en la app" />;
}

/** Activa o desactiva el enlace público y el QR, que funcionan aunque la encuesta no esté visible en la app. */
export function InterruptorEnlace({ id, activo }: { id: string; activo: boolean }) {
  return <Casilla accion={cambiarEnlace.bind(null, id)} nombre="enlace" activa={activo} etiqueta="Enlace y QR activos" />;
}
