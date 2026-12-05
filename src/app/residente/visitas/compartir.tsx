"use client";

import { useState } from "react";

/** Comparte el pase por WhatsApp, correo o donde elija el residente. Si el teléfono no tiene «Compartir», ofrece WhatsApp y copiar el enlace. */
export function CompartirPase({ codigo, visitante, fecha }: { codigo: string; visitante: string; fecha: string }) {
  const [copiado, setCopiado] = useState(false);
  const enlace = () => `${location.origin}/pase/${codigo}`;
  const texto = () => `Hola ${visitante}, este es tu pase de visita ${fecha.startsWith("del ") ? fecha : `para el ${fecha}`}. Abre el enlace y muestra el código QR en la caseta:`;

  async function compartir() {
    const url = enlace();
    try {
      if (navigator.share) {
        await navigator.share({ title: "Pase de visita", text: texto(), url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // la persona cerró el menú
    }
    await copiar();
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${texto()} ${enlace()}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.prompt("Copia este enlace:", enlace());
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={compartir} className="min-h-11 rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]">
        Compartir pase
      </button>
      <button
        type="button"
        onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${texto()} ${enlace()}`)}`, "_blank", "noopener,noreferrer")}
        className="flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface font-extrabold"
      >
        WhatsApp
      </button>
      <button type="button" onClick={copiar} className="col-span-2 min-h-11 rounded-lg border border-line bg-surface text-sm font-semibold">
        {copiado ? "Enlace copiado ✓" : "Copiar enlace"}
      </button>
    </div>
  );
}
