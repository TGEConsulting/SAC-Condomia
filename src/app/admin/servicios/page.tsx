import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { CalendarioServicios } from "@/components/CalendarioServicios";
import type { EventoServicio } from "@/lib/servicios";
import { eliminarServicio, guardarServicio } from "../servicios-acciones";

export default async function Servicios() {
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("servicios_programados")
    .select("id, servicio, titulo, descripcion, fecha, hora_inicio, hora_fin, lugar, proveedor, estado, avisar_residentes, serie_id")
    .eq("condominio_id", condominioId)
    .gte("fecha", desde)
    .order("fecha");
  return (
    <>
      <CalendarioServicios titulo="Programa" eventos={(data ?? []) as EventoServicio[]} hoy={hoy} guardar={guardarServicio} eliminar={eliminarServicio} />
    </>
  );
}
