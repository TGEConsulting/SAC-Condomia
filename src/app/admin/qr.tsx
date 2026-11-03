"use client";

import { QRCodeSVG } from "qrcode.react";

export function QR({ valor, tamano = 120 }: { valor: string; tamano?: number }) {
  return <QRCodeSVG value={valor} size={tamano} bgColor="#ffffff" fgColor="#000000" level="M" marginSize={1} />;
}

export function BotonImprimir({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      Imprimir o guardar como PDF
    </button>
  );
}
