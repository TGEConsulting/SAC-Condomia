import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import Link from "next/link";
import { cuentaDeshabilitada, cuentaPorDefecto } from "@/lib/cuentas";
import { cancelarReservacion, editarReservacion, mantenerReservacion, registrarDevolucion, resolverCancelacion, resolverEntrega, resolverReservacion } from "../acciones";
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

  const idsCuota = (data ?? []).map((r) => r.cuota_id as string | null).filter((c): c is string => !!c);
  const idsSaldo = (data ?? []).map((r) => r.saldo_favor_id as string | null).filter((c): c is string => !!c);
  const [{ data: cuotasReserva }, { data: saldosReserva }, { data: cuentas }] = await Promise.all([
    idsCuota.length ? supabase.from("cuotas").select("id, monto, recargo, monto_pagado, estado").in("id", idsCuota) : Promise.resolve({ data: [] as { id: string; monto: number; recargo: number; monto_pagado: number; estado: string }[] }),
    idsSaldo.length ? supabase.from("saldos_favor").select("id, monto, aplicado").in("id", idsSaldo) : Promise.resolve({ data: [] as { id: string; monto: number; aplicado: number }[] }),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).order("nombre"),
  ]);
  const cuotaDe = new Map((cuotasReserva ?? []).map((c) => [c.id as string, c]));
  const saldoDe = new Map((saldosReserva ?? []).map((s) => [s.id as string, Number(s.monto) - Number(s.aplicado)]));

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
      <Tabla columnas={["Área", "Quién reservó", "Cuotas", "Fecha", "Horario", "Estado", "Cuota y reembolso", "Acciones"]} vacio="Aún no hay reservaciones.">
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
              {(() => {
                const c = r.cuota_id ? cuotaDe.get(r.cuota_id) : null;
                // Reservaciones anteriores a la cuota automática: sin cuota en el sistema, pero pueden tener reembolso asignado.
                if (!c && !(Number(r.reembolso) > 0)) return "—";
                const saldo = c ? Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado) : 0;
                const pagada = c ? c.estado === "pagada" : true;
                const porDevolver = r.saldo_favor_id ? (saldoDe.get(r.saldo_favor_id) ?? 0) : 0;
                return (
                  <div className="min-w-56 space-y-2">
                    {!c ? (
                      <div>
                        <Etiqueta tono="gris">Cuota pagada antes del sistema</Etiqueta>
                        <span className="mt-1 block text-xs text-mute">Reembolsable {mxn(Number(r.reembolso))}</span>
                      </div>
                    ) : (
                    <div>
                      <Etiqueta tono={pagada ? "verde" : c.estado === "cancelada" ? "gris" : "ambar"}>{pagada ? "Cuota pagada" : c.estado === "cancelada" ? "Cuota cancelada" : "Cuota por cobrar"}</Etiqueta>
                      <span className="mt-1 block text-xs text-mute">
                        {mxn(Number(c.monto))}{!pagada && c.estado !== "cancelada" && Number(c.monto_pagado) > 0 ? ` · faltan ${mxn(saldo)}` : ""}
                        {Number(r.reembolso) > 0 ? ` · reembolsable ${mxn(Number(r.reembolso))}` : ""}
                      </span>
                      {c.estado !== "cancelada" && (
                        <Link href={`/admin/cobranza/${c.id}`} className="inline-flex min-h-11 items-center text-sm font-extrabold underline">
                          {pagada ? "Ver cuota" : "Registrar cobro"}
                        </Link>
                      )}
                      {!activa(r) && !r.reembolso_estado && c.estado !== "cancelada" && Number(c.monto_pagado) > 0 && (
                        <span className="block text-xs font-semibold text-red">La reservación se canceló y la cuota tiene {mxn(Number(c.monto_pagado))} pagados: decide cuánto se devuelve.</span>
                      )}
                    </div>
                    )}
                    {c && !activa(r) && !r.reembolso_estado && c.estado !== "cancelada" && Number(c.monto_pagado) > 0 && (
                      <details open>
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold underline">Devolver el pago por cancelación</summary>
                        <form action={resolverCancelacion.bind(null, r.id)} className="mt-1 space-y-2">
                          <label className="block text-sm font-semibold">
                            Monto a devolver ($)
                            <input name="monto" type="number" inputMode="decimal" min={0} max={Number(c.monto_pagado)} step="0.01" required defaultValue={Number(c.monto_pagado)} className={campo} />
                          </label>
                          <label className="block text-sm font-semibold">
                            Motivo (obligatorio si no devuelves todo)
                            <input name="motivo" maxLength={300} placeholder="Ej. Penalización por cancelar con menos de 5 días" className={campo} />
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]" pendiente="Guardando…">Autorizar devolución</BotonEnvio>
                            <button name="decision" value="retener" className="min-h-11 border-2 border-red px-3 text-sm font-extrabold text-red">No devolver</button>
                          </div>
                          <p className="text-xs text-mute">Lo autorizado queda como saldo a favor de la unidad; después registras aquí mismo la devolución del dinero.</p>
                        </form>
                      </details>
                    )}
                    {(r.reembolso_estado || (r.estado === "aprobada" && pagada && Number(r.reembolso) > 0 && r.fecha <= hoy)) && (
                      r.reembolso_estado === "retenido" ? (
                        <p className="text-sm font-semibold text-red">Reembolso retenido{r.reembolso_motivo ? `: ${r.reembolso_motivo}` : "."}</p>
                      ) : r.reembolso_estado === "autorizado" ? (
                        r.reembolso_devuelto_en ? (
                          <p className="text-sm font-semibold">Devueltos {mxn(Number(r.reembolso_devuelto))} el {fechaCorta(r.reembolso_devuelto_en)}.</p>
                        ) : porDevolver <= 0.009 ? (
                          <p className="text-sm font-semibold">Reembolso de {mxn(Number(r.reembolso_autorizado))} autorizado; el saldo a favor ya se aplicó a otras cuotas de la unidad.</p>
                        ) : (
                          <details>
                            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold underline">Saldo a favor {mxn(porDevolver)} · registrar devolución</summary>
                            <form action={registrarDevolucion.bind(null, r.id)} className="space-y-2">
                              <label className="block text-sm font-semibold">
                                Fecha de la devolución
                                <input name="fecha" type="date" required max={hoy} defaultValue={hoy} className={campo} />
                              </label>
                              <label className="block text-sm font-semibold">
                                Cuenta de la que salió
                                <select name="cuenta" defaultValue={cuentaPorDefecto(cuentas ?? [])} className={campo}>
                                  <option value="">Sin asignar</option>
                                  {(cuentas ?? []).map((k) => (
                                    <option key={k.id} value={k.id} disabled={cuentaDeshabilitada(k.nombre)}>{k.nombre}{cuentaDeshabilitada(k.nombre) ? " (deshabilitada)" : ""}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="block text-sm font-semibold">
                                Referencia
                                <input name="referencia" maxLength={80} placeholder="Folio o clave de la transferencia" className={campo} />
                              </label>
                              <BotonConfirmar mensaje={`¿Registrar que se devolvieron ${mxn(porDevolver)} a la unidad ${r.unidad ?? ""}? Sale de la cuenta y se resta de los ingresos.`} className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">
                                Registrar devolución de {mxn(porDevolver)}
                              </BotonConfirmar>
                            </form>
                          </details>
                        )
                      ) : (
                        <details open={!!r.entrega_reportada_en}>
                          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold underline">
                            {r.entrega_reportada_en ? "Entrega reportada · revisar" : "Sin reporte de entrega · revisar"}
                          </summary>
                          {r.entrega_reportada_en && <p className="text-xs text-mute">Reportada el {fechaCorta(r.entrega_reportada_en)}{r.entrega_nota ? ` · «${r.entrega_nota}»` : ""}</p>}
                          <form action={resolverEntrega.bind(null, r.id)} className="mt-1 space-y-2">
                            <label className="block text-sm font-semibold">
                              Reembolso a autorizar ($)
                              <input name="monto" type="number" inputMode="decimal" min={0} max={Number(r.reembolso)} step="0.01" required defaultValue={Number(r.reembolso)} className={campo} />
                            </label>
                            <label className="block text-sm font-semibold">
                              Motivo (obligatorio si retienes una parte o todo)
                              <input name="motivo" maxLength={300} placeholder="Ej. Daño en mobiliario" className={campo} />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]" pendiente="Guardando…">Autorizar reembolso</BotonEnvio>
                              <button name="decision" value="retener" className="min-h-11 border-2 border-red px-3 text-sm font-extrabold text-red">Retener todo</button>
                            </div>
                          </form>
                        </details>
                      )
                    )}
                  </div>
                );
              })()}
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
