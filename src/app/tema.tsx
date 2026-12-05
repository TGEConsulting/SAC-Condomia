"use client";

import { Moon, Sun } from "lucide-react";

export function TemaToggle() {
  function alternar() {
    const raiz = document.documentElement;
    const siguiente = raiz.dataset.theme === "dark" ? "light" : "dark";
    raiz.dataset.theme = siguiente;
    try {
      localStorage.setItem("tema", siguiente);
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label="Cambiar entre modo claro y oscuro"
      style={{ viewTransitionName: "boton-tema" }}
      className="fixed right-[calc(1rem+env(safe-area-inset-right))] top-[calc(1rem+env(safe-area-inset-top))] z-50 flex size-11 items-center justify-center border-2 border-navy bg-surface"
    >
      <Moon size={20} className="[[data-theme=dark]_&]:hidden" />
      <Sun size={20} className="hidden [[data-theme=dark]_&]:block" />
    </button>
  );
}
