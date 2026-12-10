"use client";

import { useFormStatus } from "react-dom";

/** Punto de la ronda: se bloquea mientras se guarda, para que un doble toque no lo desmarque. */
export function BotonPunto({ nombre, ok }: { nombre: string; ok: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      aria-pressed={ok}
      aria-busy={pending}
      disabled={pending}
      className={`flex min-h-14 w-full touch-manipulation items-center justify-between gap-3 border-2 border-navy px-4 text-left font-extrabold active:brightness-95 disabled:opacity-60 ${ok ? "bg-green text-tinta-fija" : "bg-surface"}`}
    >
      <span className="min-w-0 break-words">{nombre}</span>
      <span className="shrink-0">{pending ? "Guardando…" : ok ? "✓ Revisado" : "Pendiente"}</span>
    </button>
  );
}
