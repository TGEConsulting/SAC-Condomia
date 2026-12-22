"use client";

import { useState } from "react";

/**
 * Comparte el pase con la visita (WhatsApp, correo o donde elija el residente). A la caseta no hay que mandarle nada: el pase le
 * llega como aviso al crearlo y sale en «Visitas esperadas» el día de la visita.
 * Si el teléfono no tiene «Compartir», ofrece WhatsApp y copiar el enlace.
 */
export function CompartirPase({ codigo, visitante, fecha }: { codigo: string; visitante: string; fecha: string }) {
  const [copiado, setCopiado] = useState(false);
  const enlace = () => `${location.origin}/pase/${codigo}`;
  const texto = () => `Hola ${visitante}, este es tu pase de visita ${fecha.startsWith("del ") ? fecha : `para el ${fecha}`}. Abre el enlace y muestra el código QR en la caseta:`;

  const whatsapp = (mensaje: string) => window.open(`https://wa.me/?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");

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
      <p className="col-span-2 text-sm font-semibold">Envía el pase a tu visita</p>
      <button type="button" onClick={compartir} className="min-h-11 rounded-lg border border-navy bg-green font-extrabold text-tinta-fija">
        Compartir pase
      </button>
      <button
        type="button"
        onClick={() => whatsapp(`${texto()} ${enlace()}`)}
        className="flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface font-extrabold"
      >
        WhatsApp
      </button>
      <button type="button" onClick={copiar} className="col-span-2 min-h-11 rounded-lg border border-line bg-surface text-sm font-semibold">
        {copiado ? "Enlace copiado ✓" : "Copiar enlace"}
      </button>
      <p className="col-span-2 text-xs text-mute">Vigilancia ya recibió este pase en Condomia: no hace falta avisarle aparte.</p>
    </div>
  );
}
