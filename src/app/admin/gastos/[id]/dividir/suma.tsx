"use client";

import { useEffect, useState } from "react";
import { mxn } from "@/lib/finanzas";

/** Muestra cuánto suman las partidas y cuánto falta para el total del gasto, mientras se capturan. */
export function SumaPartidas({ formId, total }: { formId: string; total: number }) {
  const [suma, setSuma] = useState<number | null>(null);
  const [ivas, setIvas] = useState(0);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const calcular = () => {
      let s = 0;
      let k = 0;
      form.querySelectorAll<HTMLInputElement>('input[name^="monto_"]').forEach((i) => {
        const n = Number(i.value.replace(/[$,\s]/g, ""));
        const iva = form.querySelector<HTMLInputElement>(`input[name="${i.name.replace("monto_", "iva_")}"]`)?.checked;
        if (n > 0 && iva) k++;
        if (n > 0) s += iva ? Math.round(n * 116) / 100 : n;
      });
      setSuma(Math.round(s * 100) / 100);
      setIvas(k);
    };
    calcular();
    form.addEventListener("input", calcular);
    return () => form.removeEventListener("input", calcular);
  }, [formId]);
  if (suma === null) return null;
  const falta = Math.round((total - suma) * 100) / 100;
  // Con IVA calculado por renglón puede quedar una diferencia de centavos; al guardar se ajusta.
  const casi = falta !== 0 && Math.abs(falta) <= 0.01 * ivas + 1e-9;
  return (
    <p aria-live="polite" className={`text-sm font-extrabold ${falta === 0 || casi ? "text-navy" : "text-amber"}`}>
      Partidas: {mxn(suma)} de {mxn(total)}
      {falta === 0 ? " · cuadra con el total" : casi ? " · cuadra (diferencia de centavos por redondeo del IVA)" : falta > 0 ? ` · faltan ${mxn(falta)}` : ` · sobran ${mxn(-falta)}`}
    </p>
  );
}
