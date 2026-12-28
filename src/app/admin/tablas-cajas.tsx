"use client";

import { useEffect } from "react";

/** Copia el nombre de cada columna a sus celdas (data-label) para que, en celular, cada renglón se vea como una caja. */
export function TablasCajas() {
  useEffect(() => {
    const raiz = document.querySelector(".tablas-cajas");
    if (!raiz) return;
    const etiquetar = () => {
      raiz.querySelectorAll("table").forEach((t) => {
        // Los encabezados que ordenan traen texto extra para lectores de pantalla: se usa su data-etiqueta.
        const cabezas = [...t.querySelectorAll<HTMLElement>("thead th")].map((th) => th.dataset.etiqueta ?? th.textContent?.trim() ?? "");
        t.querySelectorAll("tbody tr").forEach((tr) => {
          // El renglón corto (FilaCorta) no es una columna: no cuenta para los nombres.
          [...tr.children].filter((td) => !td.classList.contains("fila-corta")).forEach((td, i) => {
            if (!(td instanceof HTMLElement)) return;
            if (td.dataset.label === undefined) td.dataset.label = cabezas[i] ?? "";
            // Una celda sin dato («—») no ocupa lugar en la caja del celular.
            const vacia = /^[—–-]?$/.test(td.textContent?.trim() ?? "") && !td.querySelector("a, button, input, select, img, svg");
            td.toggleAttribute("data-vacia", vacia);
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
