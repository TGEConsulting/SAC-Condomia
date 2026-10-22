"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // El código permite ubicar el fallo en los registros del servidor; el texto solo aparece en errores del navegador.
  const detalle = error.digest ? `Código ${error.digest}` : error.message ? error.message.slice(0, 140) : "";
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-5 p-6">
      <h1 className="text-3xl">Algo salió mal</h1>
      <p className="text-mute">No pudimos cargar esta pantalla. Intenta de nuevo; si persiste, avisa a tu administrador.</p>
      <button
        onClick={reset}
        className="min-h-11 w-fit border-2 border-navy bg-green px-6 font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]"
      >
        Reintentar
      </button>
      {detalle && <p className="break-words text-xs text-mute">{detalle}</p>}
    </main>
  );
}
