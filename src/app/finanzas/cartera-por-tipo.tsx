import { mxn } from "@/lib/finanzas";
import type { Recuperacion } from "@/lib/recuperacion-cartera";
import { Barras, Seccion } from "@/app/piezas-informe";

const ROJO = "#a1260f";
const casasDe = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;

/** Cuánto lleva vencido el adeudo, con cada tipo de cuota por su lado, y el movimiento de cada tipo. Lo usan el reporte mensual y el anual. */
export function CarteraPorTipo({ antiguedad, tipos, total, corte }: { antiguedad: Recuperacion["antiguedadPorTipo"]; tipos: Recuperacion["tipos"]; total: number; corte: string }) {
  const suma = (k: "inicio" | "nuevo" | "recuperado" | "cierre") => tipos.reduce((s, t) => s + t[k], 0);
  return (
    <>
      <Seccion titulo="Antigüedad del adeudo por tipo de cuota" nota={`Meses que lleva vencida cada cuota, ${corte}. Las barras se comparan dentro de cada tipo.`}>
        {antiguedad.length === 0 ? (
          <p className="text-sm">Sin adeudos vencidos.</p>
        ) : (
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 print:grid-cols-2">
            {antiguedad.map((t) => (
              <div key={t.nombre} className="break-inside-avoid">
                <h3 className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 border-b-2 border-navy pb-1 text-base">
                  <span>{t.nombre}</span>
                  <span className="text-xs font-normal text-mute">{casasDe(t.casas)}{total > 0 ? ` · ${((t.total / total) * 100).toFixed(1)} % del adeudo` : ""}</span>
                </h3>
                <Barras filas={t.rangos.map((a) => ({ nombre: `${a.nombre} (${casasDe(a.casas)})`, monto: a.monto }))} color={ROJO} total={["Vencido", t.total]} />
              </div>
            ))}
          </div>
        )}
      </Seccion>
      <Seccion titulo="Saldo por tipo de cuota" nota={`Lo que se recuperó y lo que sigue vencido ${corte}`}>
        {tipos.length === 0 ? (
          <p className="text-sm">Sin adeudos.</p>
        ) : (
          <table className="sin-cajas w-full break-inside-avoid text-sm">
            <thead>
              <tr className="bg-[#132c4b] text-xs text-white">
                <th scope="col" className="px-2 py-1 text-left">Tipo</th>
                <th scope="col" className="px-2 py-1 text-right max-sm:hidden">Al inicio</th>
                <th scope="col" className="px-2 py-1 text-right max-sm:hidden">Vencido nuevo</th>
                <th scope="col" className="px-2 py-1 text-right">Recuperado</th>
                <th scope="col" className="px-2 py-1 text-right">Vencido</th>
              </tr>
            </thead>
            <tbody>
              {tipos.map((t) => (
                <tr key={t.nombre} className="border-b border-line">
                  <td className="px-2 py-1.5">{t.nombre}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(t.inicio)}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(t.nuevo)}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(t.recuperado)}</td>
                  <td className="px-2 py-1.5 !text-right font-semibold tabular-nums">{mxn(t.cierre)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-navy font-extrabold">
                <td className="px-2 py-1.5">Total</td>
                <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(suma("inicio"))}</td>
                <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(suma("nuevo"))}</td>
                <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(suma("recuperado"))}</td>
                <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(suma("cierre"))}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </Seccion>
    </>
  );
}
