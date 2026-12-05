import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { aplicarSaldoFavor, cancelarCuota, confirmarSinAbonar, editarCuota, registrarPago } from "../../finanzas-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../../ui";

const METODOS: Record<string, string> = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
  cheque: "Cheque",
  tarjeta: "Tarjeta",
  en_linea: "En línea",
  otro: "Otro",
};

export default async function DetalleCuota({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: cBase } = await supabase.from("cuotas").select("*, vence_efectiva").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!cBase) notFound();
  const c = { ...cBase, vence: (cBase.vence_efectiva as string | null) ?? cBase.vence };

  const [{ data: favor }, { data: abonos }, { data: cuentas }, { data: cuentasPago }] = await Promise.all([
    supabase.from("saldos_favor").select("monto, aplicado, ingreso_registrado").eq("condominio_id", condominioId).eq("unidad", c.unidad),
    supabase.from("abonos").select("*").eq("cuota_id", id).order("creado_en"),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).order("nombre"),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).order("nombre"),
  ]);
  const aFavor = (favor ?? []).reduce((t, x) => t + Number(x.monto) - Number(x.aplicado), 0);
  const aFavorSinIngreso = (favor ?? []).filter((x) => x.ingreso_registrado).reduce((t, x) => t + Number(x.monto) - Number(x.aplicado), 0);
  const nombresCuenta =new Map((cuentas ?? []).map((x) => [x.id, x.nombre]));
  const total = Number(c.monto) + Number(c.recargo);
  // Se redondea a centavos: sin esto, restas como 1150.18 − 950.18 dan 199.99999999999989 y el navegador rechaza escribir 200
  const saldo = c.estado === "cancelada" ? 0 : Math.round((total - Number(c.monto_pagado)) * 100) / 100;
  const saldada = c.estado !== "cancelada" && saldo <= 0.009;
  const cancelada = c.estado === "cancelada";
  const hoy = hoyISO();
  const vencida = !cancelada && !saldada && c.vence < hoy;
  const conPagos = Number(c.monto_pagado) > 0;

  return (
    <>
      <Link href="/admin/cobranza" className="inline-flex min-h-11 items-center text-sm underline">
        ← Cobranza
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Titulo>
          Unidad {c.unidad} · {c.concepto}
        </Titulo>
        {cancelada ? (
          <Etiqueta tono="gris">Cancelada</Etiqueta>
        ) : saldada ? (
          <Etiqueta tono="verde">Pagada</Etiqueta>
        ) : vencida ? (
          <Etiqueta tono="rojo">Vencida</Etiqueta>
        ) : conPagos ? (
          <Etiqueta tono="azul">Pago parcial</Etiqueta>
        ) : (
          <Etiqueta tono="ambar">Pendiente</Etiqueta>
        )}
      </div>
      <Aviso ok={ok} error={error} />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        {[
          ["Monto", mxn(Number(c.monto))],
          ["Recargo", mxn(Number(c.recargo))],
          ["Pagado", mxn(Number(c.monto_pagado))],
          ["Saldo", mxn(saldo)],
        ].map(([e, v]) => (
          <div key={e} className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <p className="text-sm font-semibold text-mute">{e}</p>
            <p className="text-2xl font-extrabold">{v}</p>
          </div>
        ))}
      </div>
      <p className="mb-6 text-sm text-mute">
        Vence el {fechaCorta(`${c.vence}T12:00:00`)}
        {c.periodo ? ` · Periodo ${c.periodo.slice(0, 7)}` : ""}
        {cancelada && c.cancelada_motivo ? ` · Motivo de la cancelación: ${c.cancelada_motivo}` : ""}
      </p>

      {aFavor > 0.009 && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border-2 border-navy bg-green-soft p-4">
          <p className="text-sm font-semibold">
            La unidad {c.unidad} tiene <strong>{mxn(aFavor)}</strong> de saldo a favor (excedente de pagos anteriores).
            {aFavorSinIngreso > 0.009 && (
              <span className="mt-1 block font-normal">
                {mxn(aFavorSinIngreso)} ya se registraron como ingreso en el banco: al aplicarlos, el recibo se genera <strong>sin ingreso</strong> para no contarlos dos veces.
              </span>
            )}
          </p>
          {!cancelada && !saldada && (
            <form action={aplicarSaldoFavor.bind(null, id)}>
              <BotonEnvio className={botonPrimario} pendiente="Aplicando…">
                Aplicar saldo a favor a esta cuota
              </BotonEnvio>
            </form>
          )}
        </section>
      )}

      {!cancelada && !saldada && (
        <form action={registrarPago.bind(null, id)} className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-3 md:items-end">
          <h2 className="text-xl md:col-span-3">Registrar un pago</h2>
          <label className="block text-sm font-semibold">
            Monto (máximo {mxn(saldo)}, más los centavos de la casa)
            <input name="monto" type="number" min={0.01} max={Math.round((saldo + 0.99) * 100) / 100} step="0.01" defaultValue={saldo.toFixed(2)} required className={campo} />
            <span className="mt-1 block text-xs font-normal text-mute">Si el depósito incluye los centavos del número de casa (menos de $1 de más), se suman al pago.</span>
          </label>
          <label className="block text-sm font-semibold">
            Fecha del pago
            <input name="fecha" type="date" defaultValue={hoy} max={hoy} required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Método
            <select name="metodo" className={campo}>
              {Object.entries(METODOS)
                .filter(([k]) => k !== "en_linea")
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
          {aFavor > 0.009 && (
            <label className="block text-sm font-semibold md:col-span-3">
              La unidad tiene {mxn(aFavor)} de saldo a favor. ¿Tomar este pago del saldo a favor?
              <select name="saldo_favor" required defaultValue="" className={campo}>
                <option value="" disabled>
                  Elige una opción…
                </option>
                <option value="si">Sí, tomarlo del saldo a favor (no entra dinero nuevo al banco)</option>
                <option value="no">No, es un pago nuevo (depósito en el banco)</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-mute">Si eliges «Sí», la cuenta, el método y la referencia no se usan.</span>
            </label>
          )}
          <label className="block text-sm font-semibold">
            Cuenta donde se depositó
            <select name="cuenta" required={aFavor <= 0.009} className={campo}>
              {(cuentasPago ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Referencia (cheque, transferencia)
            <input name="referencia" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Nota
            <input name="nota" className={campo} />
          </label>
          {Number(c.recargo) > 0 && (
            <label className="block text-sm font-semibold md:col-span-3">
              Recargo de {mxn(Number(c.recargo))}
              <select name="recargo" required defaultValue="" className={campo}>
                <option value="" disabled>
                  Elige qué hacer con el recargo…
                </option>
                <option value="cobrar">Cobrar el recargo</option>
                <option value="condonar">Cancelar (condonar) el recargo</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-mute">
                Si lo cancelas, el recargo se quita de esta cuota, no se vuelve a aplicar y queda anotado en el pago. Si pagas el total, el monto se ajusta al saldo sin recargo.
              </span>
            </label>
          )}
          <BotonEnvio className={`${botonPrimario} md:col-span-3 md:justify-self-start`} pendiente="Registrando…">
            Registrar pago
          </BotonEnvio>
        </form>
      )}

      {!cancelada && !saldada && (
        <form action={confirmarSinAbonar.bind(null, id)} className="mb-6 flex flex-wrap items-end gap-4 border-2 border-navy bg-surface p-5">
          <div className="basis-full">
            <h2 className="text-xl">Confirmar sin abonar</h2>
            <p className="text-sm text-mute">Da el pago por recibido y genera su recibo con folio, pero no lo cuenta como ingreso. Úsalo cuando el dinero ya está registrado en otra parte (por ejemplo, en los ingresos del mes).</p>
          </div>
          <label className="block text-sm font-semibold">
            Monto (máximo {mxn(saldo)})
            <input name="monto" type="number" min={0.01} max={saldo} step="0.01" defaultValue={saldo.toFixed(2)} required className={campo} />
          </label>
          <BotonConfirmar className="min-h-11 rounded-lg border-2 border-navy bg-surface px-4 font-extrabold" mensaje="¿Confirmar este pago sin abonar? Se genera el recibo, pero no se cuenta como ingreso.">
            Confirmar sin abonar
          </BotonConfirmar>
        </form>
      )}

      <h2 className="mb-3 text-xl">Pagos recibidos</h2>
      <Tabla columnas={["Folio", "Fecha", "Monto", "Método", "Cuenta", "Referencia", "Nota"]} vacio="Aún no hay pagos.">
        {(abonos ?? []).map((a) => (
          <tr key={a.id}>
            <td className={`${celda} font-mono font-extrabold`}>
              <Link href={`/admin/cobranza/recibo/${encodeURIComponent(a.folio)}`} className="underline">
                {a.folio}
              </Link>
            </td>
            <td className={celda}>{fechaCorta(`${a.fecha}T12:00:00`)}</td>
            <td className={`${celda} font-extrabold`}>{mxn(Number(a.monto))}</td>
            <td className={celda}>{METODOS[a.metodo]}</td>
            <td className={celda}>{a.cuenta_id ? (nombresCuenta.get(a.cuenta_id) ?? "—") : "—"}</td>
            <td className={celda}>{a.referencia ?? "—"}</td>
            <td className={celda}>
              {a.sin_ingreso && <Etiqueta tono="gris">Sin ingreso</Etiqueta>}
              {a.nota ?? (a.sin_ingreso ? "" : "—")}
            </td>
          </tr>
        ))}
      </Tabla>

      {!cancelada && (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <form action={editarCuota.bind(null, id)} className="grid gap-4 border-2 border-navy bg-surface p-5">
            <h2 className="text-xl">Editar la cuota</h2>
            <label className="block text-sm font-semibold">
              Concepto
              <input name="concepto" required defaultValue={c.concepto} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Monto {conPagos && <span className="font-normal text-mute">(no se cambia: ya tiene pagos)</span>}
              <input name="monto" type="number" min={0.01} step="0.01" required defaultValue={Number(c.monto)} readOnly={conPagos} className={`${campo} ${conPagos ? "opacity-60" : ""}`} />
            </label>
            <label className="block text-sm font-semibold">
              Vencimiento
              <input name="vence" type="date" required defaultValue={c.vence} className={campo} />
            </label>
            <BotonEnvio className={botonPrimario}>Guardar cambios</BotonEnvio>
          </form>

          <form action={cancelarCuota.bind(null, id)} className="grid content-start gap-4 border-2 border-navy bg-surface p-5">
            <h2 className="text-xl">Cancelar la cuota</h2>
            {conPagos ? (
              <p className="text-sm text-mute">Una cuota con pagos registrados no se puede cancelar.</p>
            ) : (
              <>
                <p className="text-sm text-mute">La cuota deja de contar como pendiente. Queda registrada con su motivo y no se puede reactivar.</p>
                <label className="block text-sm font-semibold">
                  Motivo
                  <input name="motivo" required minLength={3} className={campo} />
                </label>
                <BotonConfirmar className="min-h-11 border-2 border-navy bg-red-soft px-6 font-extrabold text-red" mensaje="¿Cancelar esta cuota? Una cuota cancelada ya no se cobra y no se puede reactivar.">Cancelar cuota</BotonConfirmar>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
