import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { CalendarioServicios } from "@/components/CalendarioServicios";
import type { EventoServicio } from "@/lib/servicios";
import { eventosDeReservas, fechasReservadas } from "@/lib/reservas";
import { moduloActivo } from "@/lib/modulos";
import { eliminarServicio, guardarServicio } from "../servicios-acciones";

export const metadata = { title: "Programa · Administración" };

export default async function Servicios() {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const hoy = hoyISO();
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("servicios_programados")
    .select("id, servicio, titulo, descripcion, fecha, hora_inicio, hora_fin, lugar, proveedor, estado, avisar_residentes, aviso_app, aviso_correo, aviso_mensaje, serie_id")
    .eq("condominio_id", condominioId)
    .gte("fecha", desde)
    .order("fecha");
  const reservas = moduloActivo(condominio.modulos, "reservaciones") ? eventosDeReservas(await fechasReservadas(supabase, condominioId, hoy)) : [];
  const eventos = [...((data ?? []) as EventoServicio[]), ...reservas];
  return (
    <>
      <CalendarioServicios titulo="Programa" eventos={eventos} hoy={hoy} guardar={guardarServicio} eliminar={eliminarServicio} />
    </>
  );
}
