import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { cancelarReservacion, editarReservacion, mantenerReservacion, resolverReservacion } from "../acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { CalendarioReservas } from "@/components/CalendarioReservas";
import { fechasReservadas } from "@/lib/reservas";
import { Aviso, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { solicitada: "ambar", aprobada: "verde", rechazada: "rojo", cancelada: "gris" };

const NOMBRE: Record<string, string> = { solicitada: "apartado", aprobada: "reservado" };

const activa = (r: { estado: string }) => r.estado === "solicitada" || r.estado === "aprobada";
const pideCancelar = (r: { estado: string; cancelacion_solicitada_en: string | null }) => activa(r) && !!r.cancelacion_solicitada_en;

export default async function Reservaciones({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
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

  const ocupadas = await fechasReservadas(supabase, condominioId, hoy);
  const { data: areas } = await supabase.from("areas_reservables").select("nombre").eq("condominio_id", condominioId).order("nombre");
  const nombresAreas = (areas ?? []).map((a) => a.nombre as string);

  return (
    <>
      <Titulo>Reservaciones</Titulo>
      <Aviso ok={ok} error={error} />
      <div className="mb-5">
        <CalendarioReservas reservas={ocupadas} hoy={hoy} />
      </div>
      <Tabla columnas={["Área", "Quién reservó", "Cuotas", "Fecha", "Horario", "Estado", "Acciones"]} vacio="Aún no hay reservaciones.">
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
              <Etiqueta tono={TONO[r.estado]}>{NOMBRE[r.estado] ?? r.estado}</Etiqueta>
              {pideCancelar(r) && (
                <span className="mt-1 block">
                  <Etiqueta tono="rojo">Pide cancelar</Etiqueta>
                  {r.cancelacion_motivo && <span className="mt-1 block text-xs text-mute">{r.cancelacion_motivo}</span>}
                </span>
              )}
            </td>
            <td className={celda}>
              <div className="flex flex-wrap gap-2">
              {r.estado === "solicitada" && !pideCancelar(r) && (
                <>
                  <form action={resolverReservacion.bind(null, r.id, "aprobada")}>
                    <button className="min-h-11 border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]">
                      Aprobar
                    </button>
                  </form>
                  <form action={resolverReservacion.bind(null, r.id, "rechazada")}>
                    <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Rechazar</button>
                  </form>
                </>
              )}
              {activa(r) && (r.fecha >= hoy || pideCancelar(r)) && (
                <form action={cancelarReservacion.bind(null, r.id)}>
                  <BotonConfirmar mensaje={`¿Cancelar la reservación de ${r.area} del ${fechaCorta(`${r.fecha}T12:00:00`)}?`} className="min-h-11 border-2 border-red px-3 text-sm font-extrabold text-red">
                    Cancelar reservación
                  </BotonConfirmar>
                </form>
              )}
              {pideCancelar(r) && (
                <form action={mantenerReservacion.bind(null, r.id)}>
                  <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Mantener</button>
                </form>
              )}
              </div>
              {activa(r) && (
                <details className="mt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold underline">Editar</summary>
                  <form key={`${r.area}|${r.fecha}|${r.horario}|${r.estado}`} action={editarReservacion.bind(null, r.id)} className="min-w-52 space-y-2">
                    <label className="block text-sm font-semibold">
                      Tipo
                      <select name="estado" defaultValue={r.estado} className={campo}>
                        <option value="solicitada">Apartado (por aprobar)</option>
                        <option value="aprobada">Reservación confirmada</option>
                      </select>
                    </label>
                    <label className="block text-sm font-semibold">
                      Área
                      <select name="area" defaultValue={r.area} className={campo}>
                        {(nombresAreas.includes(r.area) ? nombresAreas : [r.area, ...nombresAreas]).map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-sm font-semibold">
                      Fecha
                      <input name="fecha" type="date" required defaultValue={r.fecha} className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Horario
                      <input name="horario" maxLength={40} defaultValue={r.horario ?? ""} placeholder="14:00–18:00" className={campo} />
                    </label>
                    <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">Guardar cambios</BotonEnvio>
                  </form>
                </details>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
