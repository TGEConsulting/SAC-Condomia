"use client";

import { useState } from "react";

const mxn = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

/** Monto a registrar: si supera lo que avisó el residente, hay que confirmarlo y aceptarlo antes de registrar. */
export function MontoAviso({ avisado, className }: { avisado: number; className: string }) {
  const [monto, setMonto] = useState(String(avisado));
  const excede = Number(monto) > avisado + 0.009;
  return (
    <>
      <label className="block text-sm font-semibold">
        Monto a registrar
        <input name="monto" type="number" step="0.01" inputMode="decimal" min={0.01} value={monto} onChange={(e) => setMonto(e.target.value)} required className={className} />
      </label>
      {excede && (
        <label className="flex items-start gap-3 border-2 border-navy bg-orange/30 p-3 text-sm font-semibold sm:col-span-3">
          <input type="checkbox" name="acepto_exceso" required className="mt-0.5 size-5 shrink-0 accent-green" />
          El monto a registrar ({mxn(Number(monto))}) es mayor al que avisó el residente ({mxn(avisado)}). Confirmo que verifiqué el depósito en el banco y acepto registrarlo.
        </label>
      )}
    </>
  );
}
