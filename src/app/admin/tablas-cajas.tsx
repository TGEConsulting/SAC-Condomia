"use client";

import { useEffect } from "react";

/** Copia el nombre de cada columna a sus celdas (data-label) para que, en celular, cada renglón se vea como una caja. */
export function TablasCajas() {
  useEffect(() => {
    const raiz = document.querySelector(".tablas-cajas");
    if (!raiz) return;
    const etiquetar = () => {
      raiz.querySelectorAll("table").forEach((t) => {
        const cabezas = [...t.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        t.querySelectorAll("tbody tr").forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            if (td instanceof HTMLElement && td.dataset.label === undefined) td.dataset.label = cabezas[i] ?? "";
          });
        });
      });
    };
    etiquetar();
    // Las tablas cambian al filtrar o refrescar: se vuelven a etiquetar (los atributos no disparan este observador).
    let pendiente = 0;
    const obs = new MutationObserver(() => {
      cancelAnimationFrame(pendiente);
      pendiente = requestAnimationFrame(etiquetar);
    });
    obs.observe(raiz, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      cancelAnimationFrame(pendiente);
    };
  }, []);
  return null;
}
