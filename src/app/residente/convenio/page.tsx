import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { ABIERTOS, cargarMiConvenio, fechaPago, planDePagos } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, botonSecundario } from "@/app/admin/ui";
import { AvanceConvenio, CalendarioConvenio, Desglose, EstadoConvenio, FaltaConvenio, filasAdeudo } from "@/app/convenio-vista";
import { FirmaCanvas } from "../aviso/firma-canvas";
import { Tarjeta } from "../tarjeta";
import { contestarPropuesta, retirarConvenio } from "../convenio-acciones";
import { FormularioConvenio } from "./formulario";

export const metadata = { title: "Convenio de pago · Residente" };

const BOTON = `${botonSecundario} w-full`;

export default async function MiConvenio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  const mio = unidad ? await cargarMiConvenio(supabase, condominioId, unidad) : null;

  if (!mio || !mio.propietario) {
    return (
      <Tarjeta titulo="Convenio de pago" principal>
        <p className="text-sm">{mio ? "El convenio lo pide el propietario de la casa, desde su cuenta. Si eres el propietario y ves este mensaje, pide a Administración que registre tu correo como propietario." : "Tu cuenta no tiene una casa asignada."}</p>
      </Tarjeta>
    );
  }
  const { convenio: c, opciones: o } = mio;
  const abierto = !!c && ABIERTOS.includes(c.estado);
  const vigente = c?.estado === "autorizado" || c?.estado === "incumplido";
  const puede = !abierto && o.restringe && o.adeudo > 0.009;

  return (
    <>
      <h1 className="text-xl font-extrabold">Convenio de pago</h1>
      <Aviso ok={ok} error={error} />
      {c && <EstadoConvenio c={c} casa />}

      {c?.estado === "contrapropuesta" && (
        <Tarjeta titulo="El plan que te proponen">
          <PlanPropuesto adeudo={c.adeudo} pagos={c.prop_num_pagos!} dia={c.prop_dia!} hoy={o.hoy} />
          <form action={contestarPropuesta.bind(null, c.id, true)} className="mt-4 space-y-3">
            <label className="flex min-h-11 items-start gap-3 py-2 text-sm">
              <input type="checkbox" name="acepto" required className="mt-0.5 size-6 shrink-0 accent-green" />
              <span>
                Reconozco el adeudo de <strong>{mxn(c.adeudo)}</strong> y acepto este plan. Si no pago a tiempo, el bloqueo regresa.
              </span>
            </label>
            <p className="text-sm font-semibold">Firma con tu dedo</p>
            <FirmaCanvas />
            <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Firmar este plan</BotonEnvio>
          </form>
          <form action={contestarPropuesta.bind(null, c.id, false)} className="mt-2">
            <BotonConfirmar className={BOTON} mensaje="¿No aceptar este plan? Tu solicitud se cierra y puedes pedir otra.">No me conviene</BotonConfirmar>
          </form>
        </Tarjeta>
      )}

      {c && vigente && (
        <>
          {c.atraso > 0.009 && (
            <Tarjeta titulo="Lo que falta">
              <FaltaConvenio c={c} />
            </Tarjeta>
          )}
          <Link href="/residente/perfil#avisar-pago" className={`${botonPrimario} w-full`}>Ya pagué: avisar</Link>
          <Link href="/residente/perfil#como-pagar" className={BOTON}>Cómo pagar</Link>
          <Tarjeta titulo="Cómo vas">
            <AvanceConvenio c={c} />
          </Tarjeta>
          <Tarjeta titulo="Calendario">
            <CalendarioConvenio c={c} />
          </Tarjeta>
        </>
      )}

      {c?.estado === "solicitado" && (
        <>
          <Tarjeta titulo="Lo que pediste">
            <Desglose filas={[...filasAdeudo({ cuotas: c.adeudo_cuotas, recargos: c.adeudo_recargos, fondo: c.adeudo_fondo }), [`${c.num_pagos} pagos de`, mxn(c.pagos[0].monto)], ["Primero", fechaPago(c.pagos[0].vence)], ["Último", fechaPago(c.pagos.at(-1)!.vence)]]} total={["Total", mxn(c.adeudo)]} />
          </Tarjeta>
          {c.origen === "residente" && (
            <form action={retirarConvenio.bind(null, c.id)}>
              <BotonConfirmar className={BOTON} mensaje="¿Retirar tu solicitud? Después puedes pedir otra.">Retirar mi solicitud</BotonConfirmar>
            </form>
          )}
        </>
      )}
      {c && c.estado !== "contrapropuesta" && (
        <a href={`/residente/convenio/pdf?id=${c.id}`} target="_blank" rel="noreferrer" className={BOTON}>Ver mi convenio (PDF)</a>
      )}

      {!abierto && o.adeudo > 0.009 && (
        <Tarjeta titulo={c ? "Tu adeudo hoy" : "Tu adeudo"}>
          <Desglose filas={filasAdeudo(o)} total={["Total", mxn(o.adeudo)]} />
          <p className="mt-3 text-xs text-mute">La cuota de este mes no entra: se paga aparte.</p>
        </Tarjeta>
      )}
      {puede && o.impedimento && <p role="status" className="rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">{o.impedimento}</p>}
      {puede && !o.impedimento && (
        <>
          {o.vencidas >= o.revision && <p className="rounded-xl border-2 border-navy bg-surface p-4 text-sm">Tu casa tiene {o.vencidas} cuotas vencidas. Puedes pedir el convenio, y se autoriza cuando la parte legal del condominio confirme que procede.</p>}
          <FormularioConvenio o={o} />
        </>
      )}
      {!abierto && !puede && (
        <Tarjeta titulo={c ? undefined : "No necesitas un convenio"}>
          <p className="text-sm">{o.adeudo > 0.009 ? "Tu casa no tiene servicios suspendidos por este adeudo. Puedes pagarlo desde tu cuenta." : "Tu casa no tiene cuotas vencidas."}</p>
          <Link href="/residente/perfil" className={`${BOTON} mt-3`}>Ver mi cuenta</Link>
        </Tarjeta>
      )}
    </>
  );
}

function PlanPropuesto({ adeudo, pagos, dia, hoy }: { adeudo: number; pagos: number; dia: number; hoy: string }) {
  const plan = planDePagos(adeudo, pagos, dia, hoy);
  return <Desglose filas={[[`${pagos} pagos de`, mxn(plan[0].monto)], ["Primero", fechaPago(plan[0].vence)], ["Último", fechaPago(plan[pagos - 1].vence)]]} total={["Total", mxn(adeudo)]} />;
}
