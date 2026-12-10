"use client";

import { useState } from "react";

/**
 * Comparte el pase con la visita (WhatsApp, correo o donde elija el residente) y, aparte, avisa a la caseta por WhatsApp.
 * Si el teléfono no tiene «Compartir», ofrece WhatsApp y copiar el enlace.
 */
export function CompartirPase({ codigo, visitante, fecha }: { codigo: string; visitante: string; fecha: string }) {
  const [copiado, setCopiado] = useState(false);
  const enlace = () => `${location.origin}/pase/${codigo}`;
  const texto = () => `Hola ${visitante}, este es tu pase de visita ${fecha.startsWith("del ") ? fecha : `para el ${fecha}`}. Abre el enlace y muestra el código QR en la caseta:`;

  // Aviso para la caseta: quién llega, cuándo y con qué código. El residente elige el contacto de vigilancia en WhatsApp.
  const textoCaseta = () => `Aviso de visita autorizada: ${visitante}, ${fecha.startsWith("del ") ? fecha : `el ${fecha}`}. Código del pase: ${codigo}. ${enlace()}`;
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
      <p className="col-span-2 mt-2 text-sm font-semibold">Avisa a vigilancia</p>
      <button
        type="button"
        onClick={() => whatsapp(textoCaseta())}
        className="col-span-2 flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-3 font-extrabold"
      >
        Enviar a vigilancia por WhatsApp
      </button>
      <p className="col-span-2 text-xs text-mute">Se abre WhatsApp con el nombre de tu visita, la fecha y el código; elige el contacto de la caseta.</p>
    </div>
  );
}
