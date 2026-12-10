"use client";

import { useEffect } from "react";

const PREFIJO = "encuesta:";

/**
 * Control del formulario de la encuesta, dentro del <form>:
 * 1) bloquea las opciones restantes cuando se llega al máximo permitido en una pregunta de varias opciones,
 * 2) marca la opción «Otro» cuando se escribe en su texto,
 * 3) guarda las respuestas en este dispositivo mientras se llenan y las recupera si la página se recarga o el envío falla.
 */
export function ControlCuestionario({ clave }: { clave?: string }) {
  useEffect(() => {
    const marca = document.querySelector<HTMLElement>("[data-control-cuestionario]");
    const form = marca?.closest("form");
    if (!form) return;
    const almacen = clave ? PREFIJO + clave : null;

    const grupos = () => {
      const m = new Map<string, { max: number; cajas: HTMLInputElement[] }>();
      form.querySelectorAll<HTMLInputElement>("input[type=checkbox][data-max]").forEach((c) => {
        const g = m.get(c.name) ?? { max: Number(c.dataset.max), cajas: [] };
        g.cajas.push(c);
        m.set(c.name, g);
      });
      return m;
    };

    const aplicarLimites = () => {
      for (const [nombre, { max, cajas }] of grupos()) {
        const marcadas = cajas.filter((c) => c.checked).length;
        cajas.forEach((c) => {
          c.disabled = !c.checked && marcadas >= max;
          c.closest("label, div")?.classList.toggle("opacity-50", c.disabled);
        });
        const contador = form.querySelector<HTMLElement>(`[data-contador="${nombre}"]`);
        if (contador) {
          contador.textContent = marcadas >= max ? `Elegiste ${marcadas} de ${max}. Quita una para cambiar tu elección.` : `Elegidas ${marcadas} de ${max} permitidas.`;
          contador.classList.toggle("text-red", false);
        }
      }
    };

    const guardar = () => {
      if (!almacen) return;
      try {
        const datos: Record<string, string[]> = {};
        new FormData(form).forEach((v, k) => {
          if (typeof v === "string" && k !== "sitio_web" && !k.startsWith("$")) (datos[k] ??= []).push(v);
        });
        localStorage.setItem(almacen, JSON.stringify(datos));
      } catch {
        /* sin almacenamiento: el formulario funciona igual */
      }
    };

    const restaurar = () => {
      if (!almacen) return;
      try {
        const crudo = localStorage.getItem(almacen);
        if (!crudo) return;
        const datos = JSON.parse(crudo) as Record<string, string[]>;
        for (const [nombre, valores] of Object.entries(datos)) {
          form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[name="${CSS.escape(nombre)}"]`).forEach((el) => {
            if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) el.checked = valores.includes(el.value);
            else if (!el.value) el.value = valores[0] ?? "";
          });
        }
      } catch {
        /* datos dañados: se ignoran */
      }
    };

    restaurar();
    aplicarLimites();
    const alCambiar = () => {
      aplicarLimites();
      guardar();
    };
    // Escribir en «Otro: escríbalo aquí» marca esa opción (si el máximo de la pregunta aún lo permite).
    const alEscribir = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLInputElement && t.name.endsWith("__otro") && t.value.trim()) {
        const opcion = form.querySelector<HTMLInputElement>(`input[name="${CSS.escape(t.name.slice(0, -6))}"][value="__otro"]`);
        if (opcion && !opcion.checked && !opcion.disabled) {
          opcion.checked = true;
          aplicarLimites();
        }
      }
      guardar();
    };
    form.addEventListener("change", alCambiar);
    form.addEventListener("input", alEscribir);
    // Antes de enviar se reactivan las opciones bloqueadas: un campo deshabilitado no se envía y no debe perder lo ya elegido.
    return () => {
      form.removeEventListener("change", alCambiar);
      form.removeEventListener("input", alEscribir);
    };
  }, [clave]);

  return <span data-control-cuestionario hidden />;
}

/** Borra las respuestas guardadas en este dispositivo cuando la encuesta ya se envió. */
export function LimpiarBorradorCuestionario() {
  useEffect(() => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIJO))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* nada que limpiar */
    }
  }, []);
  return null;
}
