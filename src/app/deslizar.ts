"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** ¿El dedo empezó sobre algo que se desplaza de lado (una tabla ancha)? Entonces el gesto es de esa tabla, no de las pestañas. */
function dentroDeDesplazable(el: HTMLElement | null) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 4) {
      const o = getComputedStyle(n).overflowX;
      if (o === "auto" || o === "scroll") return true;
    }
  }
  return false;
}

/**
 * Deslizar con el dedo a la izquierda abre la siguiente pestaña de la barra inferior; a la derecha, la anterior.
 * El tipo de transición indica hacia dónde se desliza la pantalla (ver globals.css).
 * Con `soloTelefono` el gesto solo funciona mientras se ve la barra inferior (pantallas angostas).
 */
export function useDeslizarPestanas(hrefs: string[], indiceActivo: number, soloTelefono = false) {
  const router = useRouter();
  const clave = hrefs.join("|");
  useEffect(() => {
    if (indiceActivo < 0) return;
    const lista = clave.split("|");
    let x0 = 0;
    let y0 = 0;
    let valido = false;
    const inicio = (e: TouchEvent) => {
      const t = e.target as HTMLElement | null;
      valido =
        e.touches.length === 1 &&
        !(soloTelefono && window.matchMedia("(min-width: 768px)").matches) &&
        !t?.closest("input, textarea, select, canvas, [role=dialog], [data-no-swipe]") &&
        !document.querySelector("[role=dialog]") &&
        !dentroDeDesplazable(t);
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    };
    const fin = (e: TouchEvent) => {
      if (!valido) return;
      valido = false;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      const destino = lista[indiceActivo + (dx < 0 ? 1 : -1)];
      if (destino) router.push(destino, { transitionTypes: [dx < 0 ? "pestana-siguiente" : "pestana-anterior"] });
    };
    document.addEventListener("touchstart", inicio, { passive: true });
    document.addEventListener("touchend", fin, { passive: true });
    return () => {
      document.removeEventListener("touchstart", inicio);
      document.removeEventListener("touchend", fin);
    };
  }, [indiceActivo, clave, router, soloTelefono]);
}

/** Tipo de transición de un enlace de la barra según su posición respecto a la pestaña activa. */
export const tipoPestana = (i: number, indiceActivo: number) =>
  indiceActivo < 0 || i === indiceActivo ? undefined : [i > indiceActivo ? "pestana-siguiente" : "pestana-anterior"];
