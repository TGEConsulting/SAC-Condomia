"use client";

import { useState } from "react";
import { BotonEnvio } from "@/app/admin/componentes";
import { botonPrimario, campo } from "@/app/admin/ui";
import { Desglose } from "@/app/convenio-vista";
import { fechaPago, planDePagos, type OpcionesConvenio } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";
import { FirmaCanvas } from "../aviso/firma-canvas";
import { Tarjeta } from "../tarjeta";
import { pedirConvenio } from "../convenio-acciones";

export function FormularioConvenio({ o }: { o: OpcionesConvenio }) {
  const [pagos, setPagos] = useState(Math.min(6, o.max));
  const [dia, setDia] = useState(10);
  const plan = planDePagos(o.adeudo, pagos, dia, o.hoy);
  const ultimo = plan[pagos - 1];
  return (
    <form action={pedirConvenio} className="space-y-4">
      <input type="hidden" name="adeudo" value={o.adeudo} />
      <Tarjeta titulo="Elige tu plan">
        <div className="space-y-3">
          <label className="block text-sm font-semibold">
            ¿En cuántos pagos?
            <select name="pagos" value={pagos} onChange={(e) => setPagos(Number(e.target.value))} className={campo}>
              {Array.from({ length: o.max - 1 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>{n} pagos mensuales</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            ¿Qué día pagas?
            <select name="dia" value={dia} onChange={(e) => setDia(Number(e.target.value))} className={campo}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>El día {n} de cada mes</option>
              ))}
            </select>
          </label>
        </div>
        <div aria-live="polite" className="mt-4 border-t border-line pt-3">
          <Desglose
            filas={[
              [`${pagos} pagos de`, mxn(plan[0].monto)],
              ["Primero", fechaPago(plan[0].vence)],
              ["Último", fechaPago(ultimo.vence)],
            ]}
            total={o.mensual > 0 ? [`Cada mes, con tu cuota de ${mxn(o.mensual)}`, mxn(plan[0].monto + o.mensual)] : undefined}
          />
          {Math.abs(ultimo.monto - plan[0].monto) > 0.009 && <p className="mt-2 text-xs text-mute">El último pago es de {mxn(ultimo.monto)}, por los centavos.</p>}
        </div>
      </Tarjeta>
      <Tarjeta titulo="Firma">
        <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">
          <li>Tus servicios regresan cuando se registre el primer pago.</li>
          <li>Las cuotas nuevas se pagan completas y aparte.</li>
          <li>Después de cada fecha tienes {o.espera} días para ponerte al corriente.</li>
          <li>Si lo autorizan después de la primera fecha, el calendario se recorre por meses completos.</li>
        </ul>
        <label className="flex min-h-11 items-start gap-3 py-2 text-sm">
          <input type="checkbox" name="acepto" required className="mt-0.5 size-6 shrink-0 accent-green" />
          <span>
            Reconozco el adeudo de <strong>{mxn(o.adeudo)}</strong> y acepto el plan. Si no pago a tiempo, el bloqueo regresa.
          </span>
        </label>
        <p className="mb-1 mt-2 text-sm font-semibold">Firma con tu dedo</p>
        <FirmaCanvas />
      </Tarjeta>
      <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar para autorizar</BotonEnvio>
    </form>
  );
}
