"use client";

import { useEffect, useRef, useState } from "react";
import { useAtraparFoco } from "@/lib/atrapar-foco";
import { X } from "lucide-react";

/** Imagen en miniatura que, al tocarla, se abre en grande (se cierra tocando fuera, la X o Escape). */
export function ImagenAmpliable({ url, alt = "Imagen del comunicado", className = "" }: { url: string; alt?: string; className?: string }) {
  const [abierta, setAbierta] = useState(false);
  const dialogo = useRef<HTMLDivElement>(null);
  useAtraparFoco(dialogo, abierta);

  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierta]);

  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} aria-label={`Ampliar: ${alt}`} className={`block ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={alt} loading="lazy" className="max-h-28 rounded-lg border border-line object-cover" />
      </button>
      {abierta && (
        <div ref={dialogo} role="dialog" aria-modal="true" aria-label={alt} data-no-swipe onClick={() => setAbierta(false)} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-3">
          <button type="button" autoFocus onClick={() => setAbierta(false)} aria-label="Cerrar imagen" className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white/90 text-tinta-fija">
            <X size={22} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
    </>
  );
}
