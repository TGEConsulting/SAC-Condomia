"use client";

import { useEffect, useRef, useState } from "react";

const mxn = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
type Cuota = { id: string; concepto: string; saldo: number };

/**
 * Cuotas a las que se aplica el aviso y monto a registrar. Un pago puede cubrir varias cuotas: se reparte en el
 * orden de la lista (la que vence primero) y se muestra cómo queda antes de registrar.
 * Si el monto supera lo que avisó el residente, hay que aceptarlo antes de registrar.
 */
export function CamposAviso({ cuotas, marcadas, avisado, className }: { cuotas: Cuota[]; marcadas: string[]; avisado: number; className: string }) {
  const [monto, setMonto] = useState(String(avisado));
  const [sel, setSel] = useState<string[]>(marcadas.filter((id) => cuotas.some((c) => c.id === id)));
  const primera = useRef<HTMLInputElement>(null);
  const excede = Number(monto) > avisado + 0.009;

  // Sin cuotas marcadas el formulario no se envía (el aviso sale junto a la lista).
  useEffect(() => {
    primera.current?.setCustomValidity(sel.length ? "" : "Marca al menos una cuota.");
  }, [sel]);

  const total = Math.max(0, Number(monto) || 0);
  const elegidas = cuotas.filter((c) => sel.includes(c.id));
  const reparto = elegidas.map((c, i) => {
    const antes = elegidas.slice(0, i).reduce((s, x) => s + x.saldo, 0);
    const aplica = Math.round(Math.min(Math.max(0, total - antes), c.saldo) * 100) / 100;
    return { ...c, aplica, queda: Math.round((c.saldo - aplica) * 100) / 100 };
  });
  const resto = Math.round(Math.max(0, total - elegidas.reduce((s, x) => s + x.saldo, 0)) * 100) / 100;
  const centavos = resto > 0 && resto < 1;

  return (
    <>
      <fieldset className="sm:col-span-3">
        <legend className="text-sm font-semibold">Aplicar a las cuotas {cuotas.length > 1 && <span className="font-normal text-mute">(puedes marcar varias)</span>}</legend>
        {cuotas.length === 0 && <p className="mt-1 text-sm text-mute">La unidad no tiene cuotas con saldo.</p>}
        <ul className="mt-1 space-y-1">
          {cuotas.map((c, i) => (
            <li key={c.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm has-[:checked]:border-mute has-[:checked]:bg-green-soft">
                <input
                  ref={i === 0 ? primera : undefined}
                  type="checkbox"
                  name="cuota"
                  value={c.id}
                  checked={sel.includes(c.id)}
                  onChange={(e) => setSel((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))}
                  className="size-5 shrink-0 accent-green"
                />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.concepto}</span>
                <span className="shrink-0 font-semibold tabular-nums">{mxn(c.saldo)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="block text-sm font-semibold">
        Monto a registrar
        <input name="monto" type="number" step="0.01" inputMode="decimal" min={0.01} value={monto} onChange={(e) => setMonto(e.target.value)} required className={className} />
      </label>
      {reparto.length > 1 && (
        <div role="status" className="rounded-lg bg-track p-3 text-sm sm:col-span-3">
          <p className="font-semibold">Así se reparte el pago:</p>
          <ul className="mt-1 space-y-0.5">
            {reparto.map((c) => (
              <li key={c.id} className="flex justify-between gap-3">
                <span className="min-w-0 [overflow-wrap:anywhere]">{c.concepto}</span>
                <span className="shrink-0 tabular-nums">
                  {c.aplica > 0 ? `${mxn(c.aplica)}${c.queda > 0.009 ? ` · queda ${mxn(c.queda)}` : " · pagada"}` : "sin abono"}
                </span>
              </li>
            ))}
          </ul>
          {resto >= 1 && <p className="mt-1 font-semibold">Sobran {mxn(resto)}: quedan como saldo a favor de la unidad.</p>}
          {centavos && <p className="mt-1 text-mute">Los {mxn(resto)} de más se suman al último pago (centavos de identificación).</p>}
        </div>
      )}
      {excede && (
        <label className="flex items-start gap-3 border-2 border-navy bg-orange/30 p-3 text-sm font-semibold sm:col-span-3">
          <input type="checkbox" name="acepto_exceso" required className="mt-0.5 size-5 shrink-0 accent-green" />
          El monto a registrar ({mxn(Number(monto))}) es mayor al que avisó el residente ({mxn(avisado)}). Confirmo que verifiqué el depósito en el banco y acepto registrarlo.
        </label>
      )}
    </>
  );
}
