import type { SupabaseClient } from "@supabase/supabase-js";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export type Bloqueo = { morosidad: boolean; fondo: boolean; desde: string | null; saldoMorosidad: number; saldoFondo: number; umbral: number };

/** Situación de la unidad frente al bloqueo de reservaciones y pases (morosidad y fondo de reserva). */
export async function cargarBloqueo(supabase: SupabaseClient, condominioId: string, unidad: string | null): Promise<Bloqueo | null> {
  if (!unidad) return null;
  const { data } = await supabase.rpc("mi_bloqueo", { p_condominio: condominioId, p_unidad: unidad });
  const b = ((data ?? []) as Record<string, unknown>[])[0];
  if (!b) return null;
  return { morosidad: !!b.por_morosidad, fondo: !!b.por_fondo, desde: (b.fondo_desde as string | null) ?? null, saldoMorosidad: Number(b.saldo_morosidad), saldoFondo: Number(b.saldo_fondo), umbral: Number(b.fondo_umbral ?? 1000) };
}

export const estaBloqueada = (b: Bloqueo | null) => !!b && (b.morosidad || b.fondo);

const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

/** En las pantallas del interfón: a una casa con restricción la caseta no le llama, y sus reglas no aplican. */
export function AvisoSinLlamadas() {
  return (
    <p role="alert" className="rounded-xl border-2 border-red bg-red-soft p-4 text-sm">
      <strong className="text-red">La caseta no llama a tu casa por ahora.</strong> Tu casa tiene restricción por adeudo, así que las reglas de «Si nadie contesta» tampoco aplican. Tus visitas, proveedores y entregas se atienden solo si acudes a la caseta. Las llamadas vuelven en cuanto regularices tu pago.
    </p>
  );
}

/** Aviso de servicios suspendidos, o advertencia previa cuando el bloqueo por fondo de reserva está por empezar. `interfon`: el condominio lo tiene encendido. */
export function AvisoBloqueo({ b, interfon = false }: { b: Bloqueo | null; interfon?: boolean }) {
  if (!b) return null;
  if (b.morosidad || b.fondo) {
    const motivos = [b.morosidad && `cuotas de mantenimiento vencidas (${MXN.format(b.saldoMorosidad)})`, b.fondo && `fondo de reserva pendiente (${MXN.format(b.saldoFondo)})`].filter(Boolean).join(" y ");
    return (
      <p role="alert" className="rounded-xl border-2 border-red bg-red-soft p-4 text-sm">
        <strong className="text-red">Servicios suspendidos.</strong> Tu unidad no puede hacer reservaciones, generar pases de visita ni recibir paquetería por {motivos}.{interfon && " La caseta tampoco llama a tu casa: tus visitas, proveedores y entregas se atienden solo si acudes a la caseta."} Se reactivan en cuanto regularices tu pago.
      </p>
    );
  }
  if (b.desde) {
    const llamadas = interfon ? ", y la caseta dejará de llamar a tu casa" : "";
    const primera = b.saldoFondo > b.umbral + 0.009;
    const limite = new Date(new Date(`${b.desde}T12:00:00`).getTime() - 86400000).toISOString().slice(0, 10);
    return (
      <p role="status" className="rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">
        <strong>Aviso del fondo de reserva.</strong>{" "}
        {primera
          ? `Tu saldo del fondo de reserva es ${MXN.format(b.saldoFondo)}. Si antes del ${fechaLarga(b.desde)} no pagas al menos ${MXN.format(b.saldoFondo - b.umbral)}, se suspenderán las reservaciones, los pases de visita y la paquetería de tu unidad${llamadas}.`
          : `Te faltan ${MXN.format(b.saldoFondo)} del fondo de reserva (la segunda mitad). Tienes hasta el ${fechaLarga(limite)}; después se suspenderán las reservaciones, los pases de visita y la paquetería de tu unidad${llamadas}.`}
      </p>
    );
  }
  return null;
}
