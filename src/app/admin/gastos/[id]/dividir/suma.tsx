"use client";

import { useEffect, useState } from "react";
import { mxn } from "@/lib/finanzas";

/** Muestra cuánto suman las partidas y cuánto falta para el total del gasto, mientras se capturan. */
export function SumaPartidas({ formId, total }: { formId: string; total: number }) {
  const [suma, setSuma] = useState<number | null>(null);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const calcular = () => {
      let s = 0;
      form.querySelectorAll<HTMLInputElement>('input[name^="monto_"]').forEach((i) => {
        const n = Number(i.value.replace(/[$,\s]/g, ""));
        if (n > 0) s += n;
      });
      setSuma(Math.round(s * 100) / 100);
    };
    calcular();
    form.addEventListener("input", calcular);
    return () => form.removeEventListener("input", calcular);
  }, [formId]);
  if (suma === null) return null;
  const falta = Math.round((total - suma) * 100) / 100;
  return (
    <p aria-live="polite" className={`text-sm font-extrabold ${falta === 0 ? "text-navy" : "text-amber"}`}>
      Partidas: {mxn(suma)} de {mxn(total)}
      {falta === 0 ? " · cuadra con el total" : falta > 0 ? ` · faltan ${mxn(falta)}` : ` · sobran ${mxn(-falta)}`}
    </p>
  );
}
