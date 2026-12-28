import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { mxn, MESES_LARGO } from "@/lib/finanzas";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "@/app/admin/ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Gastos · Contador" };

const TONO: Record<string, string> = { pendiente: "ambar", aprobado: "verde", rechazado: "rojo" };
const ESTADO: Record<string, string> = { pendiente: "Pendiente", aprobado: "Aprobado", rechazado: "Rechazado" };

/** Gastos con su comprobante, aprobación y pago, para revisión del contador (solo lectura). */
export default async function GastosContador({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string; estado?: string }>;
}) {
  const { anio, mes, estado } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["contador"]);
  const hoy = hoyISO();
  const a = Number(anio) >= 2020 && Number(anio) <= 2100 ? Number(anio) : Number(hoy.slice(0, 4));
  const m = Number(mes) >= 1 && Number(mes) <= 12 ? Number(mes) : 0;
  const mm = String(m).padStart(2, "0");

  let consulta = supabase
    .from("gastos")
    .select("id, concepto, monto, fecha, estado, proveedor, referencia, comprobante, solicitado_por, resuelto_por, resuelto_en, pagado_en, origen, cuenta_id, programado_id, categorias_gasto(nombre, tipo)")
    .eq("condominio_id", condominioId)
    .gte("fecha", m ? `${a}-${mm}-01` : `${a}-01-01`)
    .lte("fecha", m ? `${a}-${mm}-31` : `${a}-12-31`)
    .order("fecha", { ascending: false })
    .limit(500);
  if (estado && estado in ESTADO) consulta = consulta.eq("estado", estado);
  const [{ data }, { data: cuentas }, { data: personas }] = await Promise.all([
    consulta,
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId),
    supabase.rpc("gastos_personas", { p_condominio: condominioId }),
  ]);
  const nombres = new Map(((personas ?? []) as { id: string; nombre: string | null }[]).map((x) => [x.id, x.nombre]));
  const gastos = (data ?? []) as unknown as {
    id: string; concepto: string; monto: number; fecha: string; estado: string; proveedor: string | null; referencia: string | null;
    comprobante: string | null; solicitado_por: string | null; resuelto_por: string | null; resuelto_en: string | null; pagado_en: string | null; origen: string; cuenta_id: string | null; programado_id: string | null;
    categorias_gasto: { nombre: string; tipo: string } | null;
  }[];
  const comprobantes = await urlsFirmadas(supabase, gastos.map((g) => g.comprobante));
  const nombresCuenta = new Map((cuentas ?? []).map((c) => [c.id, c.nombre]));
  const suma = (xs: typeof gastos) => xs.reduce((s, g) => s + Number(g.monto), 0);
  const aprobados = gastos.filter((g) => g.estado === "aprobado");
  const porPagar = aprobados.filter((g) => !g.pagado_en);
  const sinComprobante = aprobados.filter((g) => !g.comprobante && g.origen !== "importacion");
  const periodo = `${m ? MESES_LARGO[m - 1] : "todo el año"} ${a}`;

  const tarjetas = [
    { etiqueta: `Aprobados (${periodo})`, valor: mxn(suma(aprobados)), nota: `${aprobados.length} gastos` },
    { etiqueta: "Aprobados sin pagar", valor: mxn(suma(porPagar)), nota: `${porPagar.length} gastos` },
    { etiqueta: "Por aprobar", valor: mxn(suma(gastos.filter((g) => g.estado === "pendiente"))), nota: "En espera del Presidente" },
    { etiqueta: "Aprobados sin comprobante", valor: String(sinComprobante.length), nota: sinComprobante.length ? mxn(suma(sinComprobante)) : "Todos tienen soporte" },
  ];

  return (
    <>
      <Titulo>Gastos</Titulo>
      <div className="space-y-5">
      <p className="text-sm text-mute">Consulta de solo lectura. La administración captura cada gasto con su comprobante y el Presidente lo aprueba y lo paga.</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tarjetas.map((t) => (
          <div key={t.etiqueta} className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <p className="text-sm font-semibold text-mute">{t.etiqueta}</p>
            <p className="text-2xl font-extrabold tabular-nums">{t.valor}</p>
            <p className="text-xs text-mute">{t.nota}</p>
          </div>
        ))}
      </div>

      {/* En celular los filtros van en rejilla de 2 columnas a todo el ancho; en computadora, en un renglón. */}
      <form action="/contador/gastos" className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
        <label className="flex items-center gap-2 text-sm font-semibold">
          Año
          <input name="anio" type="number" inputMode="numeric" min={2020} max={2100} defaultValue={a} className="min-h-11 w-full min-w-0 flex-1 border-2 border-navy bg-bg px-2 md:w-24 md:flex-none" />
        </label>
        <select name="mes" defaultValue={m || ""} aria-label="Mes" className="min-h-11 min-w-0 border-2 border-navy bg-bg px-2">
          <option value="">Todo el año</option>
          {MESES_LARGO.map((n, i) => (
            <option key={n} value={i + 1}>
              {n}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={estado ?? ""} aria-label="Estado" className="col-span-2 min-h-11 min-w-0 border-2 border-navy bg-bg px-2 md:col-auto">
          <option value="">Todos los estados</option>
          <option value="pendiente">Pendientes</option>
          <option value="aprobado">Aprobados</option>
          <option value="rechazado">Rechazados</option>
        </select>
        <button className="col-span-2 min-h-11 touch-manipulation border-2 border-navy bg-surface px-4 font-extrabold md:col-auto">Filtrar</button>
      </form>

      <Tabla columnas={["Fecha", "Concepto", "Categoría", "Monto", "Estado", "Pago", "Comprobante"]} vacio="No hay gastos con este filtro.">
        {gastos.map((g) => (
          <tr key={g.id}>
            <FilaCorta titulo={g.concepto} detalle={[fechaCorta(`${g.fecha}T12:00:00`), g.categorias_gasto?.nombre].filter(Boolean).join(" · ")} valor={mxn(Number(g.monto))} estado={<Etiqueta tono={g.estado === "aprobado" && !g.pagado_en ? "ambar" : TONO[g.estado]}>{g.estado === "aprobado" ? (g.pagado_en ? "Pagado" : "Sin pagar") : (ESTADO[g.estado] ?? g.estado)}</Etiqueta>} />
            <td className={celda}>{fechaCorta(`${g.fecha}T12:00:00`)}</td>
            <td className={celda}>
              <div>
              {g.concepto}
              <span className="block text-xs text-mute">
                {[g.proveedor, g.referencia, g.origen === "importacion" ? "importado" : null, g.programado_id ? "del programa mensual" : null].filter(Boolean).join(" · ")}
              </span>
              {g.solicitado_por && nombres.get(g.solicitado_por) && <span className="block text-xs text-mute">Capturó: {nombres.get(g.solicitado_por)}</span>}
              </div>
            </td>
            <td className={celda}>
              <div>
              {g.categorias_gasto?.nombre ?? "Sin categoría"}
              {g.categorias_gasto && <span className="block text-xs text-mute">{g.categorias_gasto.tipo === "fijo" ? "Gasto fijo" : g.categorias_gasto.tipo === "variable" ? "Gasto variable" : "Otro egreso"}</span>}
              </div>
            </td>
            <td className={`${celda} font-extrabold tabular-nums`}>{mxn(Number(g.monto))}</td>
            <td className={celda}>
              <div>
              <Etiqueta tono={TONO[g.estado]}>{ESTADO[g.estado] ?? g.estado}</Etiqueta>
              {g.resuelto_en && <span className="mt-1 block text-xs text-mute">el {fechaCorta(g.resuelto_en)}</span>}
              {g.estado !== "pendiente" && g.resuelto_por && nombres.get(g.resuelto_por) && (
                <span className="block text-xs text-mute">
                  {g.estado === "aprobado" ? "Aprobó" : "Rechazó"}: {nombres.get(g.resuelto_por)}
                </span>
              )}
              </div>
            </td>
            <td className={celda}>
              {g.estado !== "aprobado" ? (
                "—"
              ) : g.pagado_en ? (
                <span className="text-xs">
                  Pagado el {fechaCorta(`${g.pagado_en}T12:00:00`)}
                  {g.cuenta_id && <span className="block text-mute">{nombresCuenta.get(g.cuenta_id)}</span>}
                </span>
              ) : (
                <span className="text-xs font-semibold text-amber">Sin pagar</span>
              )}
            </td>
            <td className={celda}>{g.comprobante ? <Miniatura url={comprobantes.get(g.comprobante)} alt={`Comprobante de ${g.concepto}`} /> : <span className="text-xs text-mute">Sin comprobante</span>}</td>
          </tr>
        ))}
      </Tabla>
      </div>
    </>
  );
}
