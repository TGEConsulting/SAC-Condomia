import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { conciliarCuota, crearCuota, solicitarGasto } from "../acciones";
import { botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Cobranza() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("cuotas")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("vence", { ascending: false })
    .limit(150);
  const hoy = hoyISO();
  const lista = data ?? [];
  const vencida = (c: { estado: string; vence: string }) =>
    c.estado === "vencida" || (c.estado === "pendiente" && c.vence < hoy);

  const porCobrar = lista.filter((c) => c.estado !== "pagada").reduce((s, c) => s + Number(c.monto), 0);
  const cobrado = lista.filter((c) => c.estado === "pagada").reduce((s, c) => s + Number(c.monto), 0);
  const enMora = lista.filter(vencida).reduce((s, c) => s + Number(c.monto), 0);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Cobranza</Titulo>
        <Link
          href="/admin/cobranza/automatizada"
          className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold"
        >
          Cobranza automatizada
        </Link>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Por cobrar", porCobrar],
          ["Cobrado", cobrado],
          ["En mora", enMora],
        ].map(([e, v]) => (
          <div key={e as string} className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <p className="text-sm font-semibold text-mute">{e}</p>
            <p className="text-3xl font-extrabold">{MXN.format(v as number)}</p>
          </div>
        ))}
      </div>

      <form
        action={crearCuota}
        className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[1fr_2fr_1fr_1fr_auto] md:items-end"
      >
        <h2 className="text-xl md:col-span-5">Nueva cuota</h2>
        <label className="block">
          <span className="text-sm font-semibold">Unidad</span>
          <input name="unidad" required className={campo} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Concepto</span>
          <input name="concepto" required defaultValue="Cuota de mantenimiento" className={campo} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Monto (MXN)</span>
          <input name="monto" type="number" min={1} step="0.01" required className={campo} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Vence</span>
          <input name="vence" type="date" required className={campo} />
        </label>
        <button className={botonPrimario}>Crear</button>
      </form>

      <form
        action={solicitarGasto}
        className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_auto] md:items-end"
      >
        <h2 className="text-xl md:col-span-3">Gasto para aprobación del comité</h2>
        <label className="block">
          <span className="text-sm font-semibold">Concepto</span>
          <input name="concepto" required className={campo} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Monto (MXN)</span>
          <input name="monto" type="number" min={1} step="0.01" required className={campo} />
        </label>
        <button className={botonPrimario}>Enviar</button>
      </form>

      <Tabla columnas={["Unidad", "Concepto", "Monto", "Vence", "Estado", "Folio", ""]} vacio="Aún no hay cuotas.">
        {lista.map((c) => (
          <tr key={c.id}>
            <td className={`${celda} font-extrabold`}>{c.unidad}</td>
            <td className={celda}>{c.concepto}</td>
            <td className={celda}>{MXN.format(Number(c.monto))}</td>
            <td className={celda}>{fechaCorta(`${c.vence}T12:00:00`)}</td>
            <td className={celda}>
              {c.estado === "pagada" ? (
                <Etiqueta tono="verde">Pagada</Etiqueta>
              ) : vencida(c) ? (
                <Etiqueta tono="rojo">Vencida</Etiqueta>
              ) : (
                <Etiqueta tono="ambar">Pendiente</Etiqueta>
              )}
            </td>
            <td className={`${celda} font-mono`}>{c.folio ?? "—"}</td>
            <td className={celda}>
              {c.estado !== "pagada" && (
                <form action={conciliarCuota.bind(null, c.id)}>
                  <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">
                    Registrar pago
                  </button>
                </form>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
