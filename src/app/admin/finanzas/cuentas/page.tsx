import { contextoAdmin } from "@/lib/contexto";
import { BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, Titulo, Etiqueta } from "../../ui";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { actualizarCuenta, crearCuenta, crearTraspaso } from "../../finanzas-acciones";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Cuentas bancarias y caja · Administración" };

export default async function Cuentas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data }, { data: traspasos }] = await Promise.all([
    supabase.from("cuentas").select("*").eq("condominio_id", condominioId).order("creado_en"),
    supabase.from("traspasos").select("*").eq("condominio_id", condominioId).order("fecha", { ascending: false }).limit(15),
  ]);
  const nombres = new Map((data ?? []).map((c) => [c.id, c.nombre]));
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

  return (
    <>
      <Titulo>Cuentas bancarias y caja</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Cada cuenta parte de un saldo inicial en una fecha. El reporte suma a ese saldo los pagos recibidos y los otros ingresos, y resta los gastos aprobados de la cuenta, para mostrar el saldo al cierre de cada mes.
        Asigna la cuenta al registrar cada pago, ingreso o gasto.
      </p>

      <form action={crearCuenta} className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_1fr_1fr_auto] md:items-end">
        <h2 className="text-xl md:col-span-5">Nueva cuenta</h2>
        <label className="block text-sm font-semibold">
          Nombre
          <input name="nombre" required placeholder="Banco, Caja chica…" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            <option value="banco">Banco</option>
            <option value="caja">Caja (efectivo)</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Saldo inicial
          <input name="saldo_inicial" type="number" inputMode="decimal" step="0.01" defaultValue={0} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Saldo al día
          <input name="fecha_saldo" type="date" defaultValue={hoy} required className={campo} />
        </label>
        <BotonEnvio className={botonPrimario}>Crear</BotonEnvio>
      </form>

      <Renglones>
        {(data ?? []).length === 0 && <li className="p-4 text-mute">Aún no hay cuentas.</li>}
        {(data ?? []).map((c) => (
          <Renglon
            key={c.id}
            titulo={c.nombre}
            detalle={`${c.tipo === "caja" ? "Caja" : "Banco"} · saldo inicial al ${fechaCorta(`${c.fecha_saldo}T12:00:00`)}`}
            valor={mxn(Number(c.saldo_inicial))}
            estado={!c.activa ? <Etiqueta tono="gris">Inactiva</Etiqueta> : c.recibe_pagos ? <Etiqueta tono="verde">Recibe pagos</Etiqueta> : undefined}
          >
          <form action={actualizarCuenta.bind(null, c.id)} className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto_auto] md:items-end">
            <label className="block text-sm font-semibold">
              Nombre ({c.tipo === "caja" ? "caja" : "banco"})
              <input name="nombre" required defaultValue={c.nombre} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Saldo inicial
              <input name="saldo_inicial" type="number" inputMode="decimal" step="0.01" defaultValue={Number(c.saldo_inicial)} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Saldo al día
              <input name="fecha_saldo" type="date" defaultValue={c.fecha_saldo} required className={campo} />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="activa" defaultChecked={c.activa} className="size-5 accent-green" />
              Activa
            </label>
            <details className="border-t-2 border-line md:col-span-5">
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center gap-2 text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                <span>
                  Datos para que los residentes depositen{" "}
                  <span className="font-normal text-mute">· {c.clabe ? `${c.banco ?? "Banco"} · CLABE …${c.clabe.slice(-4)}` : "sin CLABE"}</span>
                </span>
              </summary>
              <div className="grid gap-3 pb-1 md:grid-cols-[1fr_1fr_1fr_auto]">
              <label className="block text-sm font-semibold">
                Banco
                <input name="banco" defaultValue={c.banco ?? ""} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Titular
                <input name="titular" defaultValue={c.titular ?? ""} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                CLABE (18 dígitos)
                <input name="clabe" inputMode="numeric" pattern="[0-9]{18}" maxLength={18} defaultValue={c.clabe ?? ""} className={campo} />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="recibe_pagos" defaultChecked={c.recibe_pagos} className="size-5 accent-green" />
                Mostrar a residentes
              </label>
              </div>
            </details>
            <BotonEnvio className="min-h-11 border-2 border-navy px-4 font-extrabold">Guardar</BotonEnvio>
          </form>
          </Renglon>
        ))}
      </Renglones>

      <form action={crearTraspaso} className="mt-8 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-5 md:items-end">
        <h2 className="text-xl md:col-span-5">Traspaso entre cuentas</h2>
        <p className="text-sm text-mute md:col-span-5">Mueve dinero de una cuenta a otra (por ejemplo, del banco a la caja chica). No cuenta como ingreso ni como gasto.</p>
        <label className="block text-sm font-semibold">
          De
          <select name="origen" required className={campo}>
            {(data ?? []).map((c) => (<option key={c.id} value={c.id}>{c.nombre}</option>))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          A
          <select name="destino" required defaultValue={(data ?? [])[1]?.id} className={campo}>
            {(data ?? []).map((c) => (<option key={c.id} value={c.id}>{c.nombre}</option>))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Monto
          <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Fecha
          <input name="fecha" type="date" defaultValue={hoy} required className={campo} />
        </label>
        <BotonEnvio className={botonPrimario}>Registrar</BotonEnvio>
      </form>

      {(traspasos ?? []).length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {(traspasos ?? []).map((t) => (
            <li key={t.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-2">
              <span>{fechaCorta(`${t.fecha}T12:00:00`)} · {nombres.get(t.cuenta_origen)} → {nombres.get(t.cuenta_destino)}{t.concepto ? ` · ${t.concepto}` : ""}</span>
              <span className="font-extrabold">{mxn(Number(t.monto))}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
