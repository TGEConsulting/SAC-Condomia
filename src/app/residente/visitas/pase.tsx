"use client";

import { QRCodeSVG } from "qrcode.react";

/** QR del pase. `paraVisita` es la vista que abre la persona invitada: QR más grande y sin el texto dirigido al residente. */
export function PaseQR({ codigo, recurrente, paraVisita }: { codigo: string; recurrente?: boolean; paraVisita?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 border-2 border-navy bg-white p-4 text-tinta-fija">
      <QRCodeSVG value={codigo} size={paraVisita ? 232 : 160} bgColor="#ffffff" fgColor="#132c4b" />
      <p className="font-mono text-2xl font-extrabold tracking-widest">{codigo}</p>
      {!paraVisita && <p className="text-center text-xs">{recurrente ? "Comparte este código con tu visita. Sirve todos los días del rango, dentro del horario." : "Comparte este código con tu visita. Solo se puede usar una vez."}</p>}
    </div>
  );
}
