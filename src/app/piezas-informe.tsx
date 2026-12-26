import { mxn } from "@/lib/finanzas";

/** Piezas comunes de los informes que se imprimen o se guardan en PDF: secciones, tarjetas y gráficas de barras. */
export type Par = { nombre: string; monto: number };

export const AZUL = "#1d6fa5";
export const NARANJA = "#f08a3c";
export const NEUTRO = "#c5cdd9";
export const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;

export function Seccion({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="break-after-avoid border-l-4 border-[#8cc56f] pl-2 text-lg leading-tight">{titulo}</h2>
      {nota && <p className="mt-0.5 break-after-avoid text-sm text-mute">{nota}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Tarjeta({ rotulo, valor, nota, color }: { rotulo: string; valor: string; nota: string; color: string }) {
  return (
    <div className="break-inside-avoid rounded-r-lg border border-l-4 border-line bg-surface px-3 py-2" style={{ borderLeftColor: color }}>
      <p className="text-xs font-semibold text-mute">{rotulo}</p>
      <p className="text-xl font-extrabold tabular-nums">{valor}</p>
      <p className="text-xs text-mute">{nota}</p>
    </div>
  );
}

/** Renglones con nombre, barra proporcional y monto. El total cierra la lista. */
export function Barras({ filas, color, total }: { filas: Par[]; color: string; total?: [string, number] }) {
  const max = Math.max(1, ...filas.map((f) => f.monto));
  return (
    <ul className="text-sm">
      {filas.map((f, i) => (
        <li key={`${f.nombre}-${i}`} className="break-inside-avoid py-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 [overflow-wrap:anywhere]">{f.nombre}</span>
            <span className="shrink-0 font-semibold tabular-nums">{mxn(f.monto)}</span>
          </span>
          <span aria-hidden className="mt-0.5 block h-2 rounded-r bg-track">
            <span className="block h-full rounded-r" style={{ width: `${Math.max(0, Math.min(100, (f.monto / max) * 100))}%`, background: color }} />
          </span>
        </li>
      ))}
      {total && (
        <li className="mt-1 flex justify-between gap-3 border-t-2 border-navy pt-1.5 font-extrabold">
          <span>{total[0]}</span>
          <span className="tabular-nums">{mxn(total[1])}</span>
        </li>
      )}
    </ul>
  );
}

/** Dos cifras por mes en barras, con su valor en miles de pesos. */
export function BarrasPorMes({ datos, series }: { datos: { mes: string; valores: number[] }[]; series: [string, string][] }) {
  const max = Math.max(1, ...datos.flatMap((d) => d.valores));
  const miles = (n: number) => (n / 1000).toLocaleString("es-MX", { maximumFractionDigits: max < 20000 ? 1 : 0 });
  return (
    <figure className="break-inside-avoid">
      <figcaption className="mb-2 flex flex-wrap gap-x-4 text-sm font-semibold">
        {series.map(([nombre, color]) => (
          <span key={nombre} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: color }} />{nombre}</span>
        ))}
        <span className="font-normal text-mute">miles de pesos</span>
      </figcaption>
      <div role="img" aria-label={`${series.map(([n]) => n).join(" y ")} por mes. ${datos.map((d) => `${d.mes}: ${series.map(([n], k) => `${n.toLowerCase()} ${mxn(d.valores[k])}`).join(", ")}`).join(". ")}.`}>
        <div aria-hidden className="flex h-40 items-end print:h-32 gap-1 border-b border-navy">
          {datos.map((d) => (
            <div key={d.mes} className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5">
              {series.map(([nombre, color], k) => (
                <div key={nombre} className="flex h-full w-full max-w-7 flex-col justify-end">
                  <span className="text-center text-[11px] font-semibold leading-4 tabular-nums">{d.valores[k] > 0 ? miles(d.valores[k]) : ""}</span>
                  <span className="block shrink-0 rounded-t-sm" style={{ height: `${(d.valores[k] / max) * 88}%`, background: color }} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div aria-hidden className="flex gap-1 pt-1 text-center text-xs text-mute">
          {datos.map((d) => <span key={d.mes} className="flex-1">{d.mes}</span>)}
        </div>
      </div>
    </figure>
  );
}
