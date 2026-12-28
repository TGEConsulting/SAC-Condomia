"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { confirmar } from "../confirmar";
import { cambiarEnlace, cambiarVisibilidad } from "./cuestionarios-acciones";

function Texto({ etiqueta }: { etiqueta: string }) {
  const { pending } = useFormStatus();
  return <span aria-live="polite">{pending ? "Guardando…" : etiqueta}</span>;
}

function Casilla({ accion, nombre, activa, etiqueta, confirmarAlActivar }: { accion: (formData: FormData) => void | Promise<void>; nombre: string; activa: boolean; etiqueta: string; confirmarAlActivar?: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={accion}>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 border-2 border-navy bg-surface px-3 text-sm font-extrabold">
        <input
          name={nombre}
          type="checkbox"
          defaultChecked={activa}
          onChange={async (e) => {
            const casilla = e.target;
            // Activar puede avisar a los residentes: se confirma antes; desactivar se guarda de inmediato.
            if (confirmarAlActivar && casilla.checked && !(await confirmar(confirmarAlActivar, { accion: "Mostrar" }))) {
              casilla.checked = false;
              return;
            }
            form.current?.requestSubmit();
          }}
          className="size-5 accent-green"
        />
        <Texto etiqueta={etiqueta} />
      </label>
    </form>
  );
}

/** Muestra u oculta la encuesta en la app de los residentes (y avisa una sola vez al mostrarla). Se guarda al marcarla. */
export function InterruptorVisible({ id, visible }: { id: string; visible: boolean }) {
  return (
    <Casilla
      accion={cambiarVisibilidad.bind(null, id)}
      nombre="visible"
      activa={visible}
      etiqueta="Visible en la app"
      confirmarAlActivar="¿Mostrar la encuesta en la app de los residentes? La primera vez que se muestra se les envía un aviso."
    />
  );
}

/** Activa o desactiva el enlace público y el QR, que funcionan aunque la encuesta no esté visible en la app. */
export function InterruptorEnlace({ id, activo }: { id: string; activo: boolean }) {
  return <Casilla accion={cambiarEnlace.bind(null, id)} nombre="enlace" activa={activo} etiqueta="Enlace y QR activos" />;
}
