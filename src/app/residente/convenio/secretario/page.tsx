import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { type Convenio } from "@/lib/convenios";
import { Aviso, botonSecundario } from "@/app/admin/ui";
import { DecisionConvenio, OtrasAcciones } from "@/app/convenio-decision";
import { AvanceConvenio, CalendarioConvenio, Desglose, EstadoConvenio, filasAdeudo } from "@/app/convenio-vista";
import { Tarjeta } from "../../tarjeta";

export const metadata = { title: "Convenio de la casa del Presidente · Residente" };

/** El Secretario decide aquí el convenio de la casa del Presidente, porque nadie autoriza el suyo. */
export default async function ConvenioSecretario({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const { data } = await supabase.rpc("convenios_lista", { p_condominio: condominioId });
  const convenios = (data ?? []) as Convenio[];
  const { data: r } = await supabase.rpc("convenio_reglas", { p_condominio: condominioId });
  const reglas = (r ?? { max: 8, revision: 6 }) as { max: number; revision: number };
  return (
    <>
      <h1 className="text-xl font-extrabold">Convenio de la casa del Presidente</h1>
      <Aviso ok={ok} error={error} />
      {!convenios.length && (
        <Tarjeta>
          <p className="text-sm">No hay ningún convenio por revisar.</p>
        </Tarjeta>
      )}
      {convenios.map((c) => (
        <section key={c.id} className="space-y-4">
          <EstadoConvenio c={c} />
          <Tarjeta titulo={`Casa ${c.unidad}`}>
            <Desglose
              filas={[["Propietario", c.propietario ?? "Sin nombre"], ...filasAdeudo({ cuotas: c.adeudo_cuotas, recargos: c.adeudo_recargos, fondo: c.adeudo_fondo }), ["Cuotas vencidas", c.cuotas_vencidas], ["Convenios anteriores", c.anteriores || "Ninguno"], ["Propone", `${c.num_pagos} pagos de ${mxn(c.pagos[0].monto)}`]]}
              total={[c.estado === "solicitado" ? "Debe" : "Debía al firmar", mxn(c.adeudo)]}
            />
            <a href={`/residente/convenio/pdf?id=${c.id}`} target="_blank" rel="noreferrer" className={`${botonSecundario} mt-3 w-full`}>Leer el convenio (PDF)</a>
          </Tarjeta>
          {["autorizado", "incumplido", "cumplido"].includes(c.estado) && (
            <Tarjeta titulo="Cómo va">
              <AvanceConvenio c={c} />
              <CalendarioConvenio c={c} />
            </Tarjeta>
          )}
          {c.estado === "solicitado" && c.resuelvo_como && (
            <Tarjeta titulo="Tu decisión">
              <DecisionConvenio c={c} regreso="/residente/convenio/secretario" hoy={hoyISO()} max={reglas.max} revision={reglas.revision} />
            </Tarjeta>
          )}
          <OtrasAcciones c={c} regreso="/residente/convenio/secretario" />
        </section>
      ))}
    </>
  );
}
