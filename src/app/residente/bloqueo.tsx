import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarMiConvenio, type MiConvenio } from "@/lib/convenios";
import { botonPrimario, botonSecundario } from "../admin/ui";
import { EstadoConvenio } from "../convenio-vista";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export type Bloqueo = { convenio: MiConvenio | null; morosidad: boolean; fondo: boolean; desde: string | null; saldoMorosidad: number; saldoFondo: number; umbral: number };

/** Situación de la unidad frente al bloqueo de reservaciones y pases (morosidad y fondo de reserva). */
export async function cargarBloqueo(supabase: SupabaseClient, condominioId: string, unidad: string | null): Promise<Bloqueo | null> {
  if (!unidad) return null;
  const { data } = await supabase.rpc("mi_bloqueo", { p_condominio: condominioId, p_unidad: unidad });
  const b = ((data ?? []) as Record<string, unknown>[])[0];
  if (!b) return null;
  // Solo una casa con saldo puede tener o pedir un convenio: a las demás no se les pregunta nada más
  const convenio = b.por_morosidad || b.por_fondo || b.fondo_desde || Number(b.saldo_morosidad) + Number(b.saldo_fondo) > 0.009 ? await cargarMiConvenio(supabase, condominioId, unidad) : null;
  return { convenio, morosidad: !!b.por_morosidad, fondo: !!b.por_fondo, desde: (b.fondo_desde as string | null) ?? null, saldoMorosidad: Number(b.saldo_morosidad), saldoFondo: Number(b.saldo_fondo), umbral: Number(b.fondo_umbral ?? 1000) };
}

export const estaBloqueada = (b: Bloqueo | null) => !!b && (b.morosidad || b.fondo);

const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

function Pedir({ b }: { b: Bloqueo }) {
  if (!b.convenio) return null;
  if (!b.convenio.propietario) return <p className="mt-2">Si no puedes pagar todo, el propietario de la casa puede pedir un convenio de pago desde su cuenta.</p>;
  return <Link href="/residente/convenio" className={`${botonPrimario} mt-3 w-full`}>Pedir convenio de pago</Link>;
}

/** En las pantallas del interfón: a una casa bloqueada la caseta no le llama, y sus reglas no aplican. `franja`: en el chat, fija bajo el encabezado. */
export function AvisoSinLlamadas({ franja = false }: { franja?: boolean }) {
  return (
    <p role="alert" className={franja ? "bg-red-soft px-4 py-2 text-sm" : "rounded-xl border-2 border-red bg-red-soft p-4 text-sm"}>
      <strong className="text-red">La caseta no llama a tu casa por ahora,</strong> porque está bloqueada por adeudo. Tus visitas, proveedores y entregas se atienden solo si acudes a la caseta.
      {!franja && " Las reglas de «Si nadie contesta» tampoco aplican. Las llamadas vuelven cuando se reactiven tus servicios."}
    </p>
  );
}

const SIN_LLAMADAS = "La caseta tampoco llama a tu casa: tus visitas, proveedores y entregas se atienden solo si acudes a la caseta.";

/** Aviso de servicios suspendidos, o advertencia previa cuando el bloqueo por fondo de reserva está por empezar. `interfon`: el condominio lo tiene encendido. */
export function AvisoBloqueo({ b, interfon = false }: { b: Bloqueo | null; interfon?: boolean }) {
  if (!b) return null;
  const abierto = b.convenio?.propietario ? b.convenio.convenio : null;
  if (abierto && ["solicitado", "contrapropuesta", "autorizado"].includes(abierto.estado)) {
    return (
      <Link href="/residente/convenio" className="block space-y-2 text-sm">
        {(b.morosidad || b.fondo) && abierto.situacion !== "vencido" && (
          <p role="alert" className="rounded-xl border-2 border-red bg-red-soft p-4">
            <strong className="text-red">Servicios suspendidos</strong> hasta que se registre el primer pago de tu convenio.{interfon && ` ${SIN_LLAMADAS}`}
          </p>
        )}
        <EstadoConvenio c={abierto} casa />
        {interfon && estaBloqueada(b) && abierto.situacion === "vencido" && <p>{SIN_LLAMADAS}</p>}
        <span className="inline-flex min-h-11 items-center font-semibold underline">Ver mi convenio</span>
      </Link>
    );
  }
  if (b.morosidad || b.fondo) {
    const motivos = [b.morosidad && `cuotas de mantenimiento vencidas (${MXN.format(b.saldoMorosidad)})`, b.fondo && `fondo de reserva pendiente (${MXN.format(b.saldoFondo)})`].filter(Boolean).join(" y ");
    return (
      <div role="alert" className="rounded-xl border-2 border-red bg-red-soft p-4 text-sm">
        <p>
        <strong className="text-red">Servicios suspendidos.</strong> Tu unidad no puede hacer reservaciones, generar pases de visita ni recibir paquetería por {motivos}.{interfon && ` ${SIN_LLAMADAS}`} Se reactivan en cuanto regularices tu pago.
        </p>
        <Pedir b={b} />
        <Link href="/residente/perfil#como-pagar" className={`${botonSecundario} mt-2 w-full`}>Pagar todo</Link>
      </div>
    );
  }
  if (b.desde) {
    const llamadas = interfon ? " y la caseta dejará de llamar a tu casa" : "";
    const primera = b.saldoFondo > b.umbral + 0.009;
    const limite = new Date(new Date(`${b.desde}T12:00:00`).getTime() - 86400000).toISOString().slice(0, 10);
    return (
      <div role="status" className="rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">
        <strong>Aviso del fondo de reserva.</strong>{" "}
        {primera
          ? `Tu saldo del fondo de reserva es ${MXN.format(b.saldoFondo)}. Si antes del ${fechaLarga(b.desde)} no pagas al menos ${MXN.format(b.saldoFondo - b.umbral)}, se suspenderán las reservaciones, los pases de visita y la paquetería de tu unidad${llamadas}.`
          : `Te faltan ${MXN.format(b.saldoFondo)} del fondo de reserva (la segunda mitad). Tienes hasta el ${fechaLarga(limite)}; después se suspenderán las reservaciones, los pases de visita y la paquetería de tu unidad${llamadas}.`}
        <Pedir b={b} />
      </div>
    );
  }
  // Debe lo que suspende servicios y no los tiene suspendidos: la libera la marca manual de un acuerdo anterior
  const o = b.convenio?.propietario ? b.convenio.opciones : null;
  if (o?.restringe && o.adeudo > 0.009) {
    return (
      <div role="status" className="rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">
        <strong>Debes {MXN.format(o.adeudo)}.</strong>{" "}
        {o.marca_hasta ? `Tus servicios siguen activos hasta el ${fechaLarga(o.marca_hasta)}. Para conservarlos, pide tu convenio y haz tu primer pago a más tardar ese día.` : "Puedes pedir un convenio para pagarlo en partes."}
        <Pedir b={b} />
      </div>
    );
  }
  return null;
}
