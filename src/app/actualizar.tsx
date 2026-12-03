"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Vuelve a pedir los datos de la pantalla cada cierto tiempo y al regresar a ella, mientras esté a la vista. Sirve para que un pase deje de mostrar su QR en cuanto la caseta registra la entrada. */
export function Actualizar({ cadaSegundos = 8 }: { cadaSegundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refrescar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const reloj = setInterval(refrescar, cadaSegundos * 1000);
    document.addEventListener("visibilitychange", refrescar);
    window.addEventListener("focus", refrescar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", refrescar);
      window.removeEventListener("focus", refrescar);
    };
  }, [router, cadaSegundos]);
  return null;
}
