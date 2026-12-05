import Link from "next/link";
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

  return (
    <>
      {!soloLectura && (
        <Link href="/admin/cobranza" className="inline-flex min-h-11 items-center text-sm underline">
          ← Cobranza
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Cobranza por mes</Titulo>
        <a href={`/admin/cobranza/reporte/excel?mes=${mes}`} className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
          Descargar Excel de {nombre(mes)}
        </a>
      </div>

      <h2 className="mb-2 text-lg">Resumen por mes</h2>
      <p className="mb-2 max-w-3xl text-sm text-mute">Facturado sin recargos, cobrado y pendiente de cada mes. Elige un mes para ver el detalle por unidad.</p>
      <Tabla columnas={["Mes", "Facturado", "Cobrado", "Pendiente", "% cobrado", ""]} vacio="Sin datos.">
        {meses.map((m) => {
          const ym = m.periodo.slice(0, 7);
          return (
            <tr key={m.periodo} aria-current={ym === mes ? "true" : undefined} className={ym === mes ? "bg-green-soft max-md:bg-green-soft!" : ""}>
              <td className={`${celda} font-semibold`}>{m.etiqueta ?? nombre(ym)}</td>
              <td className={celda}>{MXN.format(m.facturado)}</td>
              <td className={celda}>{MXN.format(m.cobrado)}</td>
              <td className={celda}>{MXN.format(m.pendiente)}</td>
              <td className={celda}>{m.porcentaje.toFixed(1)} %</td>
              <td className={celda}>
                <Link href={`${base}?mes=${ym}`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                  {ym === mes ? "Viendo" : "Ver detalle"}
                </Link>
              </td>
            </tr>
          );
        })}
      </Tabla>

      <h2 className="mb-2 mt-8 text-lg">Detalle de {nombre(mes)}</h2>
      {filas.length === 0 ? (
        <p className="border-2 border-navy bg-surface p-4 text-sm text-mute">No hay cuotas pendientes ni generadas de ese mes en el sistema (los meses ya pagados antes de cargar el historial solo aparecen en el resumen).</p>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            {[
              ["Por cobrar del mes", MXN.format(r.total)],
              ["Cobrado", MXN.format(r.pagado)],
              ["Pendiente", MXN.format(r.saldo)],
              ["Unidades pagadas", `${r.pagadas} de ${r.unidades} · ${r.porcentaje.toFixed(0)} %`],
            ].map(([t, v]) => (
              <div key={t} className="border-2 border-navy bg-surface p-4">
                <p className="text-sm font-semibold text-mute">{t}</p>
                <p className="text-xl font-extrabold">{v}</p>
              </div>
            ))}
          </div>
          <BuscadorTabla tabla="tabla-cobranza-mes" placeholder="Buscar unidad o propietario…" />
          <div id="tabla-cobranza-mes">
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
        </>
      )}
    </>
  );
}
