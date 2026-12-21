"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/components/tge";

/**
 * Aviso emergente común para confirmar el resultado de una acción (guardar, aprobar, enviar…).
 * Llega en la dirección (?ok=… o ?error=…) tras la acción del servidor y se muestra con el aviso de TGE UI
 * (toast, abajo a la derecha; en el celular arriba de la barra inferior). El de éxito se cierra solo a los
 * 5 segundos; el de error se queda hasta que se cierra, para que dé tiempo de leerlo.
 * Al mostrarse se quitan ok y error de la dirección, para que recargar o compartir el enlace no lo repita.
 */
export function AvisoEmergente({ ok, error }: { ok?: string; error?: string }) {
  // Una acción nueva con el mismo texto vuelve a poner ?ok= en la dirección: eso lo vuelve a mostrar.
  const senal = useSearchParams().toString();
  const mostrado = useRef<string | null>(null);

  useEffect(() => {
    if (!ok && !error) return;
    const url = new URL(window.location.href);
    const enDireccion = url.searchParams.has("ok") || url.searchParams.has("error");
    const clave = `${ok ?? ""}|${error ?? ""}`;
    if (enDireccion || mostrado.current !== clave) {
      if (error) toast.error(error);
      else toast.success(ok as string);
      mostrado.current = clave;
    }
    if (!enDireccion) return;
    // Se limpia la dirección sin volver a pedir la página al servidor.
    url.searchParams.delete("ok");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [ok, error, senal]);

  return null;
}
