import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventoServicio } from "@/lib/servicios";

/** Fecha ocupada de un área común. No incluye quién reservó. */
export interface FechaReservada {
  area: string;
  fecha: string; // AAAA-MM-DD
  horario: string | null;
  estado: "solicitada" | "aprobada";
}

/** Fechas reservadas desde dos meses atrás hasta un año adelante. */
export async function fechasReservadas(supabase: SupabaseClient, condominioId: string, hoy: string): Promise<FechaReservada[]> {
  const dia = 86400000;
  const base = Date.parse(`${hoy}T12:00:00Z`);
  const { data } = await supabase.rpc("fechas_reservadas", {
    p_condominio: condominioId,
    p_desde: new Date(base - 62 * dia).toISOString().slice(0, 10),
    p_hasta: new Date(base + 366 * dia).toISOString().slice(0, 10),
  });
  return (data ?? []) as FechaReservada[];
}

/** Las reservaciones aprobadas como eventos (de solo lectura) del calendario de Programa. */
export function eventosDeReservas(reservas: FechaReservada[]): EventoServicio[] {
  return reservas
    .filter((r) => r.estado === "aprobada")
    .map((r, i) => ({
      id: `reserva-${i}`,
      servicio: "reservacion",
      titulo: `Reservado: ${r.area}`,
      descripcion: r.horario ? `Horario: ${r.horario}` : null,
      fecha: r.fecha,
      hora_inicio: null,
      hora_fin: null,
      lugar: null,
      proveedor: null,
      estado: "programado",
      avisar_residentes: false,
      serie_id: null,
    }));
}
