import { useEffect, type RefObject } from "react";

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Para ventanas modales: mientras `abierto`, Tab y Mayús+Tab no salen de `caja`, y al cerrarse
 * el foco vuelve al control que la abrió (WCAG 2.4.3).
 */
export function useAtraparFoco(caja: RefObject<HTMLElement | null>, abierto: boolean) {
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !caja.current) return;
      const lista = Array.from(caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((el) => el.offsetParent !== null);
      if (!lista.length) return;
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const dentro = caja.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === primero || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      if (previo?.isConnected) previo.focus();
    };
  }, [caja, abierto]);
}
