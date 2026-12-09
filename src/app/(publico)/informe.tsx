import { Paperclip } from "lucide-react";
import { INFORME_EJEMPLO } from "./empresa";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

/** El informe del mes, como lo ve el comité. Abre la portada de la aplicación: es lo que la aplicación entrega cada mes. */
export function InformeEjemplo() {
  const { saldoInicial, ingresos, egresos } = INFORME_EJEMPLO;
  const suma = (f: [string, number][]) => f.reduce((s, [, v]) => s + v, 0);
  const totalIngresos = suma(ingresos);
  const totalEgresos = suma(egresos);
  const renglon = "flex items-baseline justify-between gap-4 py-1.5";
  return (
    <figure className="relative">
      <div aria-hidden className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-orange" />
      <div className="relative rounded-2xl border border-navy bg-surface p-5 text-navy sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="text-lg font-extrabold leading-tight">Informe del mes</p>
            <p className="text-sm text-mute">Condominio de ejemplo, 120 casas</p>
          </div>
          <span className="rounded-full bg-green-soft px-3 py-1 text-xs font-extrabold">Conciliado con el banco</span>
        </div>
        <dl className="mt-3 text-sm tabular-nums">
          <div className={renglon}>
            <dt className="text-mute">Saldo en banco al inicio</dt>
            <dd className="font-semibold">{MXN.format(saldoInicial)}</dd>
          </div>
          <div className={`${renglon} mt-2 border-t border-line pt-3`}>
            <dt className="font-extrabold">Ingresos</dt>
            <dd className="font-extrabold">{MXN.format(totalIngresos)}</dd>
          </div>
          {ingresos.map(([n, v]) => (
            <div key={n} className={`${renglon} pl-4`}>
              <dt className="text-mute">{n}</dt>
              <dd>{MXN.format(v)}</dd>
            </div>
          ))}
          <div className={`${renglon} mt-2 border-t border-line pt-3`}>
            <dt className="font-extrabold">Egresos</dt>
            <dd className="font-extrabold">{MXN.format(totalEgresos)}</dd>
          </div>
          {egresos.map(([n, v]) => (
            <div key={n} className={`${renglon} pl-4`}>
              <dt className="flex items-center gap-1.5 text-mute">
                {n}
                <Paperclip size={13} aria-label="con comprobante" className="shrink-0 text-blue" />
              </dt>
              <dd>{MXN.format(v)}</dd>
            </div>
          ))}
          <div className="mt-3 flex items-baseline justify-between gap-4 rounded-xl bg-[#132c4b] px-4 py-3 text-white">
            <dt className="font-extrabold">Saldo en banco al cierre</dt>
            <dd className="text-xl font-extrabold">{MXN.format(saldoInicial + totalIngresos - totalEgresos)}</dd>
          </div>
        </dl>
        <figcaption className="mt-3 flex items-center gap-2 text-xs text-mute">
          <Paperclip size={13} aria-hidden className="shrink-0 text-blue" />
          Cada egreso abre su factura. Cifras de ejemplo.
        </figcaption>
      </div>
    </figure>
  );
}
