"use client";

import { useEffect } from "react";

/** Fallo dentro de una pantalla de la caseta (por ejemplo, sin señal): se conservan el encabezado y la barra inferior. */
export default function ErrorVigilante({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <h1 className="text-2xl">Algo salió mal</h1>
      <p className="text-mute">No se pudo completar. Revisa la señal del teléfono e intenta de nuevo; si persiste, avisa a la administración.</p>
      <button onClick={reset} className="min-h-14 w-full touch-manipulation rounded-lg border border-navy bg-green text-lg font-extrabold text-tinta-fija">
        Reintentar
      </button>
      {error.digest && <p className="break-words text-xs text-mute">Código {error.digest}</p>}
    </div>
  );
}
