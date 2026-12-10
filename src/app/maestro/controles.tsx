"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

/** Botón de estado de un ticket: marca el estado actual y se bloquea mientras se guarda el cambio. */
export function BotonEstado({ activo, children }: { activo: boolean; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      aria-pressed={activo}
      aria-busy={pending}
      disabled={pending}
      className={`min-h-11 touch-manipulation border-2 border-navy px-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-60 ${activo ? "bg-green text-tinta-fija" : "bg-bg"}`}
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}

/** Copia un enlace al portapapeles (o abre el menú de compartir del teléfono) y lo confirma en el propio botón. */
export function CopiarEnlace({ url, etiqueta = "Copiar enlace" }: { url: string; etiqueta?: string }) {
  const [estado, setEstado] = useState<"" | "copiado" | "error">("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setEstado("copiado");
    } catch {
      setEstado("error");
    }
    setTimeout(() => setEstado(""), 2500);
  }
  return (
    <button type="button" onClick={copiar} className="min-h-11 touch-manipulation border-2 border-navy bg-surface px-3 text-sm font-extrabold active:brightness-95">
      <span role="status">{estado === "copiado" ? "Copiado" : estado === "error" ? "No se pudo copiar" : etiqueta}</span>
    </button>
  );
}
