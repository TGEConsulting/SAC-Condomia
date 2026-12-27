"use client";

import { useState } from "react";
import { fechaPago, leerCalendario, planDePagos, type OpcionesConvenio } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";
import { BotonEnvio } from "../../../componentes";
import { capturarConvenio } from "../../../convenios-acciones";
import { botonPrimario, campo } from "../../../ui";

export function FormularioCaptura({ unidad, o, propietario, correo }: { unidad: string; o: OpcionesConvenio; propietario: string; correo: string }) {
  const [modo, setModo] = useState<"mensual" | "fechas">("mensual");
  const [pagos, setPagos] = useState(Math.min(6, o.max));
  const [dia, setDia] = useState(10);
  const [texto, setTexto] = useState("");
  const valido = pagos >= 2 && pagos <= 60 && dia >= 1 && dia <= 28;
  const plan = valido ? planDePagos(o.adeudo, pagos, dia, o.hoy) : [];
  const calendario = leerCalendario(texto);
  const suma = calendario?.reduce((s, p) => s + p.monto, 0) ?? 0;
  const cuantos = modo === "mensual" ? pagos : (calendario?.length ?? 0);
  return (
    <form action={capturarConvenio.bind(null, unidad)} className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Propietario
          <input name="propietario" required minLength={3} maxLength={150} defaultValue={propietario} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Correo para sus avisos
          <input name="correo" type="email" maxLength={200} defaultValue={correo} className={campo} />
        </label>
      </div>
      <fieldset className="flex flex-wrap gap-x-6">
        <legend className="text-sm font-semibold">Pagos</legend>
        {([["mensual", "Iguales, cada mes"], ["fechas", "Como están en el papel"]] as const).map(([k, t]) => (
          <label key={k} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="modo" value={k} checked={modo === k} onChange={() => setModo(k)} className="size-5 accent-green" />
            {t}
          </label>
        ))}
      </fieldset>
      {modo === "mensual" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Cuántos
              <input name="pagos" type="number" min={2} max={60} required value={pagos || ""} onChange={(e) => setPagos(Number(e.target.value))} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Día de cada mes (1 a 28)
              <input name="dia" type="number" min={1} max={28} required value={dia || ""} onChange={(e) => setDia(Number(e.target.value))} className={campo} />
            </label>
          </div>
          {valido && <p role="status" className="text-sm">{pagos} pagos de <strong>{mxn(plan[0].monto)}</strong>, del {fechaPago(plan[0].vence)} al {fechaPago(plan[pagos - 1].vence)}.</p>}
        </>
      ) : (
        <>
          <label className="block text-sm font-semibold">
            Pagos que faltan, uno por renglón: fecha y monto
            <textarea name="calendario" rows={6} required value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"31/01/2027 1,000.00\n28/02/2027 1,000.00"} className={`${campo} py-2 font-mono`} />
          </label>
          {texto && (
            <p role="status" className={`text-sm ${calendario && Math.abs(suma - o.adeudo) < 0.01 ? "" : "font-semibold text-red"}`}>
              {!calendario ? "Hay un renglón que no se entiende. Escribe la fecha y el monto: 31/01/2027 1,000.00" : Math.abs(suma - o.adeudo) < 0.01 ? `${calendario.length} pagos que suman ${mxn(suma)}, igual que el adeudo.` : `Suman ${mxn(suma)} y el adeudo es de ${mxn(o.adeudo)}. Deben ser iguales.`}
            </p>
          )}
        </>
      )}
      {cuantos > o.max && (
        <label className="block text-sm font-semibold">
          Acuerdo de Asamblea que aprobó más de {o.max} pagos
          <input name="acuerdo" required minLength={5} maxLength={300} placeholder="Asamblea del 22 de noviembre, acuerdo A-09" className={campo} />
        </label>
      )}
      <BotonEnvio className={botonPrimario}>Capturar convenio</BotonEnvio>
    </form>
  );
}
