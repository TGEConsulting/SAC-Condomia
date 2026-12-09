"use client";

import { useEffect, useRef } from "react";

/**
 * Envía el formulario en cuanto terminan de subirse las fotos indicadas (FotoInput avisa con el evento «foto-lista»).
 * Si falta algún dato obligatorio, el navegador lo señala en lugar de enviar.
 */
export function EnvioAlCompletarFotos({ campos }: { campos: string[] }) {
  const ancla = useRef<HTMLSpanElement>(null);
  const enviado = useRef(false);
  const lista = campos.join(",");

  useEffect(() => {
    const form = ancla.current?.closest("form");
    if (!form) return;
    const revisar = () => {
      if (enviado.current) return;
      const completas = lista.split(",").every((n) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value);
      if (!completas) return;
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      enviado.current = true;
      form.requestSubmit();
    };
    form.addEventListener("foto-lista", revisar);
    return () => form.removeEventListener("foto-lista", revisar);
  }, [lista]);

  return <span ref={ancla} hidden />;
}
