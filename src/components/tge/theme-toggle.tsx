"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "./button";

/**
 * Cambia entre modo claro y oscuro y lo recuerda en el navegador. Igual que en TGE UI, pero guarda la
 * preferencia en «tema», la llave que ya usa Condomia (la lee el script de src/app/layout.tsx antes de dibujar),
 * y los iconos cambian por CSS para que no parpadeen al cargar.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const alternar = () => {
    const raiz = document.documentElement;
    const siguiente = raiz.dataset.theme === "dark" ? "light" : "dark";
    raiz.dataset.theme = siguiente;
    try {
      localStorage.setItem("tema", siguiente);
    } catch {
      /* Sin almacenamiento: el tema dura solo esta visita. */
    }
  };
  return (
    <Button variant="ghost" size="icon" aria-label="Cambiar entre modo claro y oscuro" onClick={alternar} className={className}>
      <Moon aria-hidden="true" className="[[data-theme=dark]_&]:hidden" />
      <Sun aria-hidden="true" className="hidden [[data-theme=dark]_&]:block" />
    </Button>
  );
}
