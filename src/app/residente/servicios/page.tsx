import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { CalendarioServicios } from "@/components/CalendarioServicios";
import type { EventoServicio } from "@/lib/servicios";

export default async function Servicios() {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const hoy = hoyISO();
  const dia = 86400000;
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - 62 * dia).toISOString().slice(0, 10);
  const hasta = new Date(Date.parse(`${hoy}T12:00:00Z`) + 366 * dia).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("servicios_programados")
    .select("id, servicio, titulo, descripcion, fecha, hora_inicio, hora_fin, lugar, proveedor, estado, avisar_residentes, serie_id")
    .eq("condominio_id", condominioId)
    .gte("fecha", desde)
    .lte("fecha", hasta)
    .order("fecha");
  return (
    <>
      <CalendarioServicios titulo="Programa" eventos={(data ?? []) as EventoServicio[]} hoy={hoy} />
    </>
  );
}
