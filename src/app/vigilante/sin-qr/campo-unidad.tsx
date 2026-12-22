"use client";

import { useRef } from "react";
import { campo } from "@/app/admin/ui";

/**
 * Número de casa, comprobado en el teléfono contra las casas del condominio: si no existe, el navegador lo avisa
 * junto al campo y no se envía nada, así no se pierden las fotos ya tomadas por un rechazo del servidor.
 * `inicial` la llena y se puede corregir. Con `fija`, la casa ya la autorizó por el interfón y no se puede cambiar.
 */
export function CampoUnidad({ validas, fija, inicial }: { validas: string[]; fija?: string; inicial?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const revisar = () => {
    const el = ref.current;
    if (!el) return;
    const v = el.value.trim();
    // Sin lista (no se pudo consultar) no se bloquea: el servidor lo comprueba de todos modos.
    const falta = validas.length > 0 && /^[0-9]{1,3}$/.test(v) && !validas.includes(v);
    el.setCustomValidity(falta ? `La casa ${v} no existe en este condominio. Revisa el número.` : "");
  };
  return (
    <label className="block text-sm font-semibold">
      Número de casa que visita (obligatorio)
      <input ref={ref} name="unidad" required inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} defaultValue={fija ?? inicial} readOnly={!!fija} onInput={revisar} onBlur={(e) => { revisar(); if (e.currentTarget.value) e.currentTarget.reportValidity(); }} placeholder="Solo el número de casa, ej. 53" title="Escribe solo el número de casa, sin letras" className={campo} />
      <span className="mt-1 block text-xs font-normal text-mute">Solo el número de casa (sin letras ni comas): así le llega el aviso al residente.</span>
    </label>
  );
}
