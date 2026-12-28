"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/tge";

/** Fallo dentro de una pantalla de la caseta (por ejemplo, sin señal): se conservan el encabezado y la barra inferior. */
export default function ErrorVigilante({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="space-y-3">
      <h1 className="text-2xl">Algo salió mal</h1>
      <ErrorState mensaje="No se pudo completar. Revisa la señal del teléfono e intenta de nuevo; si persiste, avisa a la administración." onReintentar={retry} />
      {error.digest && <p className="break-words text-xs text-mute">Código {error.digest}</p>}
    </div>
  );
}
