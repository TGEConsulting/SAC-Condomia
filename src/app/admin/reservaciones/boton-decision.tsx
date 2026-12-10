"use client";

import { useFormStatus } from "react-dom";

/**
 * Botón de envío que manda un valor propio (name/value) y pide confirmación antes:
 * para las decisiones que no se deshacen, como retener un reembolso.
 */
export function BotonDecision({ name, value, mensaje, className = "", children }: { name: string; value: string; mensaje: string; className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
      onClick={(e) => {
        if (!window.confirm(mensaje)) e.preventDefault();
      }}
    >
      {pending ? "Un momento…" : children}
    </button>
  );
}
