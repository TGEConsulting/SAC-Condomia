"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { preguntarAntes } from "../componentes";

/**
 * Botón de envío que manda un valor propio (name/value) y pide confirmación antes:
 * para las decisiones que no se deshacen, como retener un reembolso.
 */
export function BotonDecision({ name, value, mensaje, className = "", children }: { name: string; value: string; mensaje: string; className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  const confirmado = useRef(false);
  return (
    <button
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
      onClick={(e) => preguntarAntes(e, confirmado, mensaje, typeof children === "string" ? children : undefined)}
    >
      {pending ? "Un momento…" : children}
    </button>
  );
}
