"use client";

import { QRCodeSVG } from "qrcode.react";

export function PaseQR({ codigo }: { codigo: string }) {
  return (
    <div className="flex flex-col items-center gap-2 border-2 border-navy bg-white p-4 text-[#132c4b]">
      <QRCodeSVG value={codigo} size={160} bgColor="#ffffff" fgColor="#132c4b" />
      <p className="font-mono text-2xl font-extrabold tracking-widest">{codigo}</p>
      <p className="text-center text-xs">Comparte este código con tu visita. Solo se puede usar una vez.</p>
    </div>
  );
}
