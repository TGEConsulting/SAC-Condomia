import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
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

  // Mismo criterio que el bloqueo: cuotas vencidas de meses anteriores (sin fondo de reserva ni el mes en curso)
  const unidades = [...new Set((data ?? []).map((r) => r.unidad as string | null).filter((u): u is string => !!u))];
  const hoy = hoyISO();
  const { data: cuotas } = unidades.length
    ? await supabase.from("cuotas").select("unidad, monto, recargo, monto_pagado").eq("condominio_id", condominioId).in("unidad", unidades).in("estado", ["pendiente", "vencida"]).neq("tipo", "fondo_reserva").lt("vence", hoy).lt("periodo", `${hoy.slice(0, 7)}-01`)
    : { data: [] };
  const adeudo = new Map<string, number>();
  for (const c of cuotas ?? []) {
    const saldo = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
    if (saldo > 0.009) adeudo.set(c.unidad as string, (adeudo.get(c.unidad as string) ?? 0) + saldo);
  }

  return (
    <>
      <Titulo>Reservaciones</Titulo>
      <Tabla columnas={["Área", "Quién reservó", "Cuotas", "Fecha", "Horario", "Estado", "Solicitudes"]} vacio="Aún no hay reservaciones.">
        {(data ?? []).map((r) => (
          <tr key={r.id}>
            <td className={`${celda} font-extrabold`}>{r.area}</td>
            <td className={celda}>
              <span className="font-semibold">{nombres.get(r.residente_id) ?? "—"}</span>
              {r.unidad && <span className="block text-xs text-mute">Unidad {r.unidad}</span>}
            </td>
            <td className={celda}>
              {!r.unidad ? (
                "—"
              ) : adeudo.has(r.unidad) ? (
                <>
                  <Etiqueta tono="rojo">Con adeudo</Etiqueta>
                  <span className="mt-1 block text-xs text-mute">{mxn(adeudo.get(r.unidad) ?? 0)} vencido</span>
                </>
              ) : (
                <Etiqueta tono="verde">Al corriente</Etiqueta>
              )}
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
