"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/tge";

/** Fallo dentro de un panel: el menú se queda y la pantalla dice que no cargó, con Reintentar (vuelve a pedir los datos). */
export function ErrorPanel({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="space-y-3">
      <h1 className="text-3xl">No pudimos cargar esta información</h1>
      <ErrorState mensaje="Tus datos siguen guardados. Revisa tu conexión e intenta de nuevo; si persiste, avisa a soporte." onReintentar={retry} />
      {error.digest && <p className="break-words text-xs text-mute">Código {error.digest}</p>}
    </div>
  );
}
