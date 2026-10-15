import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { resolverReservacion } from "../acciones";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { solicitada: "ambar", aprobada: "verde", rechazada: "rojo", cancelada: "gris" };

export default async function Reservaciones() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("reservaciones")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("fecha", { ascending: false })
    .limit(100);
  const ids = [...new Set((data ?? []).map((r) => r.residente_id as string))];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));

  return (
    <>
      <Titulo>Reservaciones</Titulo>
      <Tabla columnas={["Área", "Quién reservó", "Fecha", "Horario", "Estado", "Solicitudes"]} vacio="Aún no hay reservaciones.">
        {(data ?? []).map((r) => (
          <tr key={r.id}>
            <td className={`${celda} font-extrabold`}>{r.area}</td>
            <td className={celda}>
              <span className="font-semibold">{nombres.get(r.residente_id) ?? "—"}</span>
              {r.unidad && <span className="block text-xs text-mute">Unidad {r.unidad}</span>}
            </td>
            <td className={celda}>{fechaCorta(`${r.fecha}T12:00:00`)}</td>
            <td className={celda}>{r.horario ?? "—"}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[r.estado]}>{r.estado}</Etiqueta>
            </td>
            <td className={celda}>
              {r.estado === "solicitada" && (
                <div className="flex gap-2">
                  <form action={resolverReservacion.bind(null, r.id, "aprobada")}>
                    <button className="min-h-11 border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]">
                      Aprobar
                    </button>
                  </form>
                  <form action={resolverReservacion.bind(null, r.id, "rechazada")}>
                    <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Rechazar</button>
                  </form>
                </div>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
