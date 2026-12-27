"use client";

import { useId, useState } from "react";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { botonPrimario, botonSecundario, campo } from "@/app/admin/ui";
import { fechaPago, planDePagos, type Convenio } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";
import { cerrarOReabrirConvenio, resolverConvenio } from "@/app/convenio-decision-acciones";

/** Autorizar, proponer otro plan o rechazar. La usan el Presidente y, para la casa del Presidente, el Secretario. */
export function DecisionConvenio({ c, regreso, hoy, max, revision }: { c: Convenio; regreso: string; hoy: string; max: number; revision: number }) {
  const [modo, setModo] = useState<"" | "proponer" | "rechazar">("");
  const [pagos, setPagos] = useState(Math.min(c.num_pagos, max));
  const [dia, setDia] = useState(c.dia_pago ?? 10);
  const legal = c.cuotas_vencidas >= revision;
  const largo = c.num_pagos > max;
  const falta = c.origen === "administracion" && !c.papel_ruta;
  const id = useId();
  const plan = planDePagos(c.adeudo, pagos, dia, hoy);
  const campoLegal = legal && (
    <label className="block text-sm font-semibold">
      ¿Quién confirmó por la parte legal que procede, y cuándo?
      <input name="revision_legal" required minLength={5} maxLength={300} placeholder="Lic. Nombre Apellido, 5 de enero" className={campo} />
      <span className="mt-1 block text-xs font-normal text-mute">La casa tiene {c.cuotas_vencidas} cuotas vencidas; desde {revision} se pide esta confirmación.</span>
    </label>
  );
  return (
    <div className="space-y-3">
      {!legal && !largo && !falta && (
        <p className="rounded-lg border border-line bg-green-soft p-3 text-sm">
          Está dentro de las reglas del condominio: máximo {max} pagos y menos de {revision} cuotas vencidas.
        </p>
      )}
      {c.acuerdo_asamblea && <p className="rounded-lg border border-line p-3 text-sm">Acuerdo de Asamblea: {c.acuerdo_asamblea}</p>}
      {falta && <p className="rounded-lg border border-line bg-amber-soft p-3 text-sm">Se puede autorizar cuando Administración suba el papel firmado.</p>}
      {!modo && (
        <form action={resolverConvenio.bind(null, c.id, "autorizar", regreso)} className="space-y-3">
          {!falta && campoLegal}
          {largo && !c.acuerdo_asamblea && (
            <label className="block text-sm font-semibold">
              Acuerdo de Asamblea que aprobó más de {max} pagos
              <input name="acuerdo" required minLength={5} maxLength={300} className={campo} />
            </label>
          )}
          {!falta && (
            <BotonConfirmar className={`${botonPrimario} w-full`} mensaje={`¿Autorizar el convenio de la casa ${c.unidad}: ${c.num_pagos} pagos por ${mxn(c.adeudo)}? El bloqueo se quita cuando se registre el primer pago.`}>
              Autorizar
            </BotonConfirmar>
          )}
        </form>
      )}
      {modo === "proponer" && (
        <form action={resolverConvenio.bind(null, c.id, "proponer", regreso)} className="space-y-3 rounded-lg border border-line p-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Pagos
              <select name="pagos" value={pagos} onChange={(e) => setPagos(Number(e.target.value))} className={campo}>
                {Array.from({ length: max - 1 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Día de cada mes
              <select name="dia" value={dia} onChange={(e) => setDia(Number(e.target.value))} className={campo}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <p role="status" className="text-sm">
            {pagos} pagos de <strong>{mxn(plan[0].monto)}</strong>. Si la casa lo firma hoy, del {fechaPago(plan[0].vence)} al {fechaPago(plan[pagos - 1].vence)}.
          </p>
          <label className="block text-sm font-semibold">
            Motivo (lo lee la casa)
            <textarea name="motivo" rows={2} maxLength={500} className={`${campo} py-2`} />
          </label>
          {campoLegal}
          <p className="text-sm text-mute">Cuando la casa firme este plan, queda autorizado sin que tengas que volver a entrar.</p>
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar propuesta</BotonEnvio>
        </form>
      )}
      {modo === "rechazar" && (
        <form action={resolverConvenio.bind(null, c.id, "rechazar", regreso)} className="space-y-3 rounded-lg border border-line p-3">
          <label htmlFor={id} className="block text-sm font-semibold">Motivo (lo lee la casa)</label>
          <textarea id={id} name="motivo" rows={3} required minLength={5} maxLength={500} className={`${campo} py-2`} />
          <BotonEnvio className={`${botonSecundario} w-full text-red`} pendiente="Enviando…">Rechazar convenio</BotonEnvio>
        </form>
      )}
      <div className="grid gap-2">
        {modo ? (
          <button type="button" onClick={() => setModo("")} className={`${botonSecundario} w-full`}>Volver</button>
        ) : (
          <>
            {c.origen === "residente" && (
              <button type="button" onClick={() => setModo("proponer")} className={`${botonSecundario} w-full`}>Proponer otro plan</button>
            )}
            <button type="button" onClick={() => setModo("rechazar")} className={`${botonSecundario} w-full text-red`}>Rechazar con motivo</button>
          </>
        )}
      </div>
    </div>
  );
}

/** Cancelar un convenio abierto o reactivar uno sin cumplir, según lo que esta persona pueda hacer con él. */
export function OtrasAcciones({ c, regreso, administra = false }: { c: Convenio; regreso: string; administra?: boolean }) {
  const cancela = c.estado === "autorizado" || c.estado === "contrapropuesta" ? !!c.resuelvo_como : c.estado === "solicitado" && c.origen === "administracion" && administra;
  const reactiva = !!c.resuelvo_como && (c.estado === "incumplido" || (c.estado === "cumplido" && c.falta > 0.009));
  const caja = "border-2 border-navy bg-surface px-4 py-1 sm:px-5";
  const titulo = "con-flecha flex min-h-11 cursor-pointer items-center font-extrabold";
  return (
    <>
      {reactiva && (
        <details className={caja}>
          <summary className={titulo}><span>Reactivar por un pago registrado tarde</span></summary>
          <form action={cerrarOReabrirConvenio.bind(null, c.id, "reactivar", regreso)} className="mb-4 mt-2 space-y-3">
            <p className="text-sm">Úsalo cuando la casa pagó a tiempo y el pago se registró después. Primero se registra el pago: si todavía falta, no se reactiva.</p>
            <label className="block text-sm font-semibold">
              Motivo
              <input name="motivo" required minLength={5} maxLength={300} className={campo} />
            </label>
            <BotonEnvio className={botonPrimario}>Reactivar convenio</BotonEnvio>
          </form>
        </details>
      )}
      {cancela && (
        <details className={caja}>
          <summary className={titulo}><span>Cancelar este convenio</span></summary>
          <form action={cerrarOReabrirConvenio.bind(null, c.id, "cancelar", regreso)} className="mb-4 mt-2 space-y-3">
            <label className="block text-sm font-semibold">
              Motivo (lo lee la casa)
              <input name="motivo" required minLength={5} maxLength={300} className={campo} />
            </label>
            <BotonConfirmar className={`${botonSecundario} text-red`} mensaje={c.liberado && c.estado === "autorizado" ? `¿Cancelar el convenio? La casa ${c.unidad} vuelve a quedar sujeta al bloqueo por su adeudo.` : "¿Cancelar el convenio?"}>Cancelar convenio</BotonConfirmar>
          </form>
        </details>
      )}
    </>
  );
}
