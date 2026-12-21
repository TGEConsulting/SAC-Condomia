"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/tge";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // El código permite ubicar el fallo en los registros del servidor; el texto solo aparece en errores del navegador.
  const detalle = error.digest ? `Código ${error.digest}` : error.message ? error.message.slice(0, 140) : "";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl">Algo salió mal</h1>
      <ErrorState mensaje="No pudimos cargar esta pantalla. Intenta de nuevo; si persiste, avisa a tu administrador." onReintentar={reset} />
      {detalle && <p className="break-words text-xs text-mute">{detalle}</p>}
    </main>
  );
}
