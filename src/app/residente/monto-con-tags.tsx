"use client";

import { useEffect, useRef, useState } from "react";
import { CAMPO_TAG, CLASES_TAG, MAX_TAGS, NOMBRE_TAG, totalTags, type PreciosTag, type TagsPedidos } from "@/lib/tags-aviso";

const mxn = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

/**
 * Tags nuevos (opcional) y monto del aviso de pago. Solo ofrece los tags que tienen precio. El monto debe incluirlos:
 * se revisa aquí para no perder el comprobante ya elegido, y otra vez en la base.
 */
export function MontoConTags({ precios, children }: { precios: PreciosTag; children: React.ReactNode }) {
  const [pedidos, setPedidos] = useState<TagsPedidos>({ peatonal: 0, vehicular: 0 });
  const [monto, setMonto] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const ofrecidos = CLASES_TAG.filter((c) => precios[c] !== null);
  const total = totalTags(pedidos, precios);
  const falta = total > 0 && monto !== "" && Number(monto) < total - 0.009;

  useEffect(() => {
    campo.current?.setCustomValidity(falta ? `El monto debe incluir tus tags: al menos ${mxn(total)}.` : "");
  }, [falta, total]);

  return (
    <>
      {ofrecidos.length > 0 && (
        <fieldset>
          <legend className="font-semibold">Tags nuevos (opcional)</legend>
          <p className="text-xs text-mute">Si tu transferencia incluye tags, elige cuántos. Si no, déjalo así.</p>
          <ul className="mt-1 space-y-1">
            {ofrecidos.map((c) => (
              <li key={c}>
                <label className={`flex min-h-11 items-center gap-3 rounded-lg border px-3 py-1.5 ${pedidos[c] ? "border-mute bg-green-soft" : "border-line bg-bg"}`}>
                  <span className="min-w-0 flex-1">
                    {NOMBRE_TAG[c]} <span className="block text-xs text-mute">{mxn(precios[c] ?? 0)} cada uno</span>
                  </span>
                  <select name={CAMPO_TAG[c]} value={pedidos[c]} onChange={(e) => setPedidos((p) => ({ ...p, [c]: Number(e.target.value) }))} className="min-h-11 shrink-0 rounded-lg border border-line bg-surface px-3 font-semibold">
                    {Array.from({ length: MAX_TAGS + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "Ninguno" : n}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block font-semibold">
          Monto <span aria-hidden>*</span>
          <input
            ref={campo}
            name="monto"
            type="number"
            inputMode="decimal"
            min={1}
            max={1000000}
            step="0.01"
            required
            placeholder="0.00"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            aria-describedby={total > 0 ? "monto-tags" : undefined}
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3"
          />
        </label>
        {children}
      </div>
      <p id="monto-tags" role="status" className={`text-sm ${falta ? "font-semibold text-red" : "text-mute"} ${total > 0 ? "" : "hidden"}`}>
        {total > 0 && (falta ? `El monto debe incluir tus tags: al menos ${mxn(total)}.` : `Tus tags suman ${mxn(total)}. Escribe el total que transferiste, con los tags incluidos.`)}
      </p>
    </>
  );
}
