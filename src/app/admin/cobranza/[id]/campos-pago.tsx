"use client";

import { useState } from "react";
import { campo } from "../../ui";

const mxn = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Monto del pago y recargo de la cuota. El recargo se puede agregar, cambiar o quitar (0) al registrar el pago;
 * el saldo y el monto sugerido se recalculan al momento.
 */
export function CamposPago({ monto, pagado, recargo }: { monto: number; pagado: number; recargo: number }) {
  // La parte del recargo que ya está pagada no se puede quitar.
  const minimo = r2(Math.max(0, pagado - monto));
  const [nuevo, setNuevo] = useState(recargo.toFixed(2));
  const valor = Number(nuevo);
  const recargoOk = nuevo.trim() !== "" && Number.isFinite(valor) && valor >= minimo;
  const saldo = r2(monto + (recargoOk ? valor : recargo) - pagado);
  const [pago, setPago] = useState(r2(monto + recargo - pagado).toFixed(2));
  const [tocado, setTocado] = useState(false);
  const cambio = recargoOk && Math.abs(valor - recargo) > 0.009;

  return (
    <>
      <label className="block text-sm font-semibold">
        Monto (máximo {mxn(saldo)}, más los centavos de la casa)
        <input
          name="monto"
          type="number"
          min={0.01}
          max={r2(saldo + 0.99)}
          step="0.01" inputMode="decimal"
          value={tocado ? pago : saldo.toFixed(2)}
          onChange={(e) => {
            setTocado(true);
            setPago(e.target.value);
          }}
          required
          className={campo}
        />
        <span className="mt-1 block text-xs font-normal text-mute">Si el depósito incluye los centavos del número de casa (menos de $1 de más), se suman al pago.</span>
      </label>
      <label className="block text-sm font-semibold">
        Recargo de esta cuota
        <input
          name="recargo_monto"
          type="number"
          min={minimo}
          step="0.01" inputMode="decimal"
          value={nuevo}
          onChange={(e) => {
            setNuevo(e.target.value);
            setTocado(false);
          }}
          required
          className={campo}
        />
        <span className="mt-1 block text-xs font-normal text-mute">
          {recargo > 0 ? `Hoy tiene ${mxn(recargo)} de recargo. ` : "Hoy no tiene recargo. "}
          Escribe un monto para agregarlo o cambiarlo, o 0 para quitarlo{minimo > 0 ? ` (mínimo ${mxn(minimo)}, que ya está pagado)` : ""}.
        </span>
        {cambio && (
          <span role="status" className="mt-1 block text-xs font-semibold">
            {valor <= minimo + 0.009 && recargo > 0 ? "Se quitará el recargo" : recargo > 0 ? `El recargo quedará en ${mxn(valor)}` : `Se agregará un recargo de ${mxn(valor)}`}; el saldo queda en {mxn(saldo)}. Ya no se recalculará en automático.
          </span>
        )}
      </label>
    </>
  );
}
