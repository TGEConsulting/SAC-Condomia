"use client";

import { useFormStatus } from "react-dom";
import { useRef, useState } from "react";
import { confirmar } from "../confirmar";

/** Botón de envío que se bloquea y muestra «Guardando…» mientras el formulario se procesa. */
export function BotonEnvio({
  children,
  className = "",
  pendiente = "Guardando…",
  disabled,
}: {
  children: React.ReactNode;
  className?: string;
  pendiente?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending || disabled} aria-busy={pending} className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}>
      {pending ? pendiente : children}
    </button>
  );
}

/**
 * Detiene el primer clic, pregunta y, si la respuesta es sí, repite el clic para enviar el formulario con ese mismo botón.
 * Antes de preguntar revisa los campos obligatorios, para no confirmar algo que no se va a enviar.
 */
export function preguntarAntes(e: React.MouseEvent<HTMLButtonElement>, confirmado: React.RefObject<boolean>, mensaje: string, accion?: string) {
  if (confirmado.current) {
    confirmado.current = false;
    return;
  }
  e.preventDefault();
  const boton = e.currentTarget;
  if (boton.form && !boton.formNoValidate && !boton.form.noValidate && !boton.form.reportValidity()) return;
  void confirmar(mensaje, { accion }).then((si) => {
    if (!si || !boton.isConnected) return;
    confirmado.current = true;
    boton.click();
  });
}

/** Botón que pide confirmación antes de enviar el formulario (acciones que no se pueden deshacer). */
export function BotonConfirmar({
  children,
  mensaje,
  className = "",
  etiqueta,
  formAction,
  formNoValidate,
}: {
  children: React.ReactNode;
  mensaje: string;
  className?: string;
  etiqueta?: string;
  /** Acción distinta a la del formulario (segundo botón del mismo formulario). */
  formAction?: (datos: FormData) => void | Promise<void>;
  formNoValidate?: boolean;
}) {
  const { pending } = useFormStatus();
  const confirmado = useRef(false);
  return (
    <button
      aria-label={etiqueta}
      formAction={formAction}
      formNoValidate={formNoValidate}
      disabled={pending}
      className={`${className} disabled:opacity-60`}
      onClick={(e) => preguntarAntes(e, confirmado, mensaje, typeof children === "string" ? children : undefined)}
    >
      {pending ? "Un momento…" : children}
    </button>
  );
}

/** Cuadro de búsqueda que filtra las filas de la tabla indicada (por su id) mientras se escribe. */
export function BuscadorTabla({ tabla, placeholder = "Buscar…" }: { tabla: string; placeholder?: string }) {
  const [visibles, setVisibles] = useState<number | null>(null);
  function filtrar(texto: string) {
    const q = texto.trim().toLowerCase();
    const filas = document.querySelectorAll<HTMLElement>(`#${tabla} tbody tr, #${tabla} [data-fila]`);
    let n = 0;
    filas.forEach((tr) => {
      const campos = Array.from(tr.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input:not([type=checkbox]), select"))
        .map((c) => c.value)
        .join(" ");
      const coincide = !q || `${tr.textContent} ${campos}`.toLowerCase().includes(q);
      tr.hidden = !coincide;
      if (coincide && tr.getClientRects().length > 0) n++;
    });
    setVisibles(q ? n : null);
  }
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <input
        type="search"
        onChange={(e) => filtrar(e.target.value)}
        placeholder={placeholder}
        aria-label="Buscar en la tabla"
        className="min-h-11 w-full max-w-sm rounded-lg border border-line bg-surface px-3"
      />
      <span role="status" className="text-sm text-mute">{visibles !== null ? (visibles === 1 ? "1 resultado" : `${visibles} resultados`) : ""}</span>
    </div>
  );
}

/** Copia un texto (o lo comparte, si el teléfono lo permite). */
export function BotonCopiar({ texto, children = "Copiar", className = "", titulo }: { texto: string; children?: React.ReactNode; className?: string; titulo?: string }) {
  const [hecho, setHecho] = useState(false);
  async function copiar() {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: titulo, url: texto });
        return;
      }
      await navigator.clipboard.writeText(texto);
      setHecho(true);
      setTimeout(() => setHecho(false), 2000);
    } catch {
      // El usuario canceló o el navegador no lo permite: no hay nada que avisar.
    }
  }
  return (
    <button type="button" onClick={copiar} className={className}>
      <span aria-live="polite">{hecho ? "Copiado" : children}</span>
    </button>
  );
}
