import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyISO } from "@/lib/fechas";
import { cargarMorosidad } from "@/lib/finanzas";
import { cargarCobranzaMes, resumenCobranza } from "@/lib/cobranza-mes";
import { BuscadorTabla } from "@/app/admin/componentes";
import { celda, Etiqueta, Tabla, Titulo } from "@/app/admin/ui";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombre = (ym: string) => {
  const [a, m] = ym.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
};
/** Parte cobrada de lo facturado. La base entrega la morosidad (lo que falta), así que se resta de 100. */
const cobradoPct = (m: { facturado: number; porcentaje: number }) => (m.facturado > 0 ? `${Math.max(0, 100 - m.porcentaje).toFixed(1)} %` : "Sin cuotas");
const TONO = { pagada: "verde", parcial: "azul", pendiente: "ambar", vencida: "rojo" } as const;

/** Cobranza por mes: resumen de cada mes y detalle por unidad. Con `soloLectura` (contador) no enlaza a pantallas de la administración. */
export async function CobranzaMesVista({
  supabase,
  condominioId,
  base,
  mes: mesParam,
  soloLectura = false,
}: {
  supabase: SupabaseClient;
  condominioId: string;
  base: string;
  mes?: string;
  soloLectura?: boolean;
}) {
  const hoy = hoyISO();
  const mes = mesParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : hoy.slice(0, 7);
  const [resumenMeses, filas] = await Promise.all([cargarMorosidad(supabase, condominioId, "2024-01-01"), cargarCobranzaMes(supabase, condominioId, mes, hoy)]);
  const r = resumenCobranza(filas);
  const meses = [...resumenMeses].sort((a, b) => b.periodo.localeCompare(a.periodo));
  // En celular: los 12 meses más recientes a la vista y el resto plegado, cada uno en un renglón que lleva al detalle.
  const RECIENTES = 12;
  const renglonMes = (m: (typeof meses)[number]) => {
    const ym = m.periodo.slice(0, 7);
    return (
      <li key={m.periodo} className="border-b border-line last:border-b-0">
        <Link
          href={`${base}?mes=${ym}#detalle`}
          aria-current={ym === mes ? "true" : undefined}
          className={`flex min-h-11 items-center justify-between gap-3 px-3 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue ${ym === mes ? "bg-green-soft" : ""}`}
        >
          <span className="min-w-0">
            <span className="block font-semibold first-letter:uppercase">{m.etiqueta ?? nombre(ym)}</span>
            <span className="block text-sm text-mute">Pendiente {MXN.format(m.pendiente)}{ym === mes ? " · viendo" : ""}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-extrabold tabular-nums">{cobradoPct(m)}</span>
            {m.facturado > 0 && <span className="block text-xs text-mute">cobrado</span>}
          </span>
        </Link>
      </li>
    );
  };
  const anteriores = meses.slice(RECIENTES);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Cobranza por mes</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href={soloLectura ? "/contador/cartera" : "/admin/reportes/cartera"} className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Recuperación de cartera
          </Link>
          <a href={`/admin/cobranza/reporte/excel?mes=${mes}`} className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Descargar Excel de {nombre(mes)}
          </a>
        </div>
      </div>

      <h2 className="mb-2 text-lg">Resumen por mes</h2>
      <p className="mb-2 max-w-3xl text-sm text-mute">Facturado sin recargos, cobrado y pendiente de cada mes. Elige un mes para ver el detalle por unidad.</p>
      <div className="border-2 border-navy bg-surface md:hidden">
        {meses.length === 0 ? (
          <p className="p-3 text-sm text-mute">Sin datos.</p>
        ) : (
          <>
            <ul>{meses.slice(0, RECIENTES).map(renglonMes)}</ul>
            {anteriores.length > 0 && (
              <details className="group border-t border-line" open={anteriores.some((m) => m.periodo.slice(0, 7) === mes)}>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                  Meses anteriores ({anteriores.length})
                  <span aria-hidden className="text-xl transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
                </summary>
                <ul className="border-t border-line">{anteriores.map(renglonMes)}</ul>
              </details>
            )}
          </>
        )}
      </div>
      <div className="hidden md:block">
      <Tabla columnas={["Mes", "Facturado", "Cobrado", "Pendiente", "% cobrado", ""]} vacio="Sin datos.">
        {meses.map((m) => {
          const ym = m.periodo.slice(0, 7);
          return (
            <tr key={m.periodo} aria-current={ym === mes ? "true" : undefined} className={ym === mes ? "bg-green-soft max-md:bg-green-soft!" : ""}>
              <td className={`${celda} font-semibold`}>{m.etiqueta ?? nombre(ym)}</td>
              <td className={celda}>{MXN.format(m.facturado)}</td>
              <td className={celda}>{MXN.format(m.cobrado)}</td>
              <td className={celda}>{MXN.format(m.pendiente)}</td>
              <td className={celda}>{cobradoPct(m)}</td>
              <td className={celda}>
                <Link href={`${base}?mes=${ym}#detalle`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                  {ym === mes ? "Viendo" : "Ver detalle"}
                </Link>
              </td>
            </tr>
          );
        })}
      </Tabla>
      </div>

      <h2 id="detalle" className="mb-2 mt-8 scroll-mt-24 text-lg">Detalle de {nombre(mes)}</h2>
      {filas.length === 0 ? (
        <p className="border-2 border-navy bg-surface p-4 text-sm text-mute">No hay cuotas pendientes ni generadas de ese mes en el sistema (los meses ya pagados antes de cargar el historial solo aparecen en el resumen).</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Por cobrar del mes", MXN.format(r.total)],
              ["Cobrado", MXN.format(r.pagado)],
              ["Pendiente", MXN.format(r.saldo)],
              ["Unidades pagadas", `${r.pagadas} de ${r.unidades} · ${r.porcentaje.toFixed(0)} %`],
            ].map(([t, v]) => (
              <div key={t} className="min-w-0 border-2 border-navy bg-surface p-3 sm:p-4">
                <p className="text-sm font-semibold text-mute">{t}</p>
                <p className="text-base font-extrabold tabular-nums [overflow-wrap:anywhere] sm:text-xl">{v}</p>
              </div>
            ))}
          </div>
          <BuscadorTabla tabla="tabla-cobranza-mes" placeholder="Buscar unidad o propietario…" />
          <div id="tabla-cobranza-mes">
            <ul className="border-2 border-navy bg-surface md:hidden">
              {filas.map((f) => (
                <li key={f.unidad} data-fila className="border-b border-line last:border-b-0">
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                      <span className="min-w-0">
                        <span className="block font-extrabold">Casa {f.unidad}</span>
                        <span className="block truncate text-sm text-mute">{f.propietario ?? "Sin propietario registrado"}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-right">
                        <span>
                          <span className="block font-extrabold tabular-nums">{MXN.format(f.saldo)}</span>
                          <Etiqueta tono={TONO[f.estado]}>{f.estado}</Etiqueta>
                        </span>
                        <span aria-hidden className="text-xl font-extrabold transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
                      </span>
                    </summary>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 pb-3 text-sm">
                      {[
                        ["Cuota", MXN.format(f.cuota)],
                        ["Fondo de reserva", f.fondo ? MXN.format(f.fondo) : "—"],
                        ["Recargo", f.recargo ? MXN.format(f.recargo) : "—"],
                        ["Pagado", MXN.format(f.pagado)],
                      ].map(([t, v]) => (
                        <div key={t}>
                          <dt className="text-xs font-semibold text-mute">{t}</dt>
                          <dd className="font-semibold tabular-nums">{v}</dd>
                        </div>
                      ))}
                      {!soloLectura && (
                        <Link href={`/admin/cobranza/unidad/${encodeURIComponent(f.unidad)}`} className="col-span-2 inline-flex min-h-11 items-center font-extrabold underline">
                          Ver estado de cuenta de la casa {f.unidad}
                        </Link>
                      )}
                    </dl>
                  </details>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
            <Tabla columnas={["Unidad", "Propietario", "Cuota", "Fondo de reserva", "Recargo", "Pagado", "Saldo", "Estado"]}>
              {filas.map((f) => (
                <tr key={f.unidad}>
                  <td className={`${celda} font-extrabold`}>
                    {soloLectura ? (
                      f.unidad
                    ) : (
                      <Link href={`/admin/cobranza/unidad/${encodeURIComponent(f.unidad)}`} className="inline-flex min-h-11 min-w-11 items-center underline">
                        {f.unidad}
                      </Link>
                    )}
                  </td>
                  <td className={celda}>{f.propietario ?? "—"}</td>
                  <td className={celda}>{MXN.format(f.cuota)}</td>
                  <td className={celda}>{f.fondo ? MXN.format(f.fondo) : "—"}</td>
                  <td className={celda}>{f.recargo ? MXN.format(f.recargo) : "—"}</td>
                  <td className={celda}>{MXN.format(f.pagado)}</td>
                  <td className={celda}>{MXN.format(f.saldo)}</td>
                  <td className={celda}>
                    <Etiqueta tono={TONO[f.estado]}>{f.estado}</Etiqueta>
                  </td>
                </tr>
              ))}
            </Tabla>
            </div>
          </div>
        </>
      )}
    </>
  );
}
