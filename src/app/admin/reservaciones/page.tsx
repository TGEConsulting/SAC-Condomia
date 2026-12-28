import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { Enlace as Link } from "@/app/enlace";
import { cuentaDeshabilitada, cuentaPorDefecto } from "@/lib/cuentas";
import { apartarMesaDirectiva, cancelarReservacion, editarReservacion, mantenerReservacion, registrarDevolucion, resolverCancelacion, resolverEntrega, resolverReservacion } from "../acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { CalendarioReservas } from "@/components/CalendarioReservas";
import { fechasReservadas } from "@/lib/reservas";
import { Aviso, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";
import { BotonDecision } from "./boton-decision";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Reservaciones · Administración" };

const TONO: Record<string, string> = { solicitada: "ambar", aprobada: "verde", rechazada: "rojo", cancelada: "gris" };

const NOMBRE: Record<string, string> = { solicitada: "apartado", aprobada: "reservado" };

type Reservacion = {
  id: string;
  area: string;
  residente_id: string;
  unidad: string | null;
  fecha: string;
  horario: string | null;
  estado: string;
  cancelacion_solicitada_en: string | null;
  cancelacion_motivo: string | null;
  cuota_id: string | null;
  saldo_favor_id: string | null;
  reembolso: number | null;
  reembolso_estado: string | null;
  reembolso_motivo: string | null;
  reembolso_autorizado: number | null;
  reembolso_devuelto: number | null;
  reembolso_devuelto_en: string | null;
  entrega_reportada_en: string | null;
  entrega_nota: string | null;
  reglamento_titulo: string | null;
  reglamento_firma: string | null;
  reglamento_firmado_en: string | null;
  mesa_directiva: boolean;
  motivo: string | null;
};

const activa = (r: { estado: string }) => r.estado === "solicitada" || r.estado === "aprobada";
const pideCancelar = (r: { estado: string; cancelacion_solicitada_en: string | null }) => activa(r) && !!r.cancelacion_solicitada_en;

// En celular los botones ocupan todo el ancho; en escritorio vuelven a su tamaño.
const btn = "min-h-11 w-full border-2 px-3 py-1 text-sm font-extrabold md:w-auto";
const btnVerde = `${btn} border-navy bg-green text-tinta-fija`;
const btnNeutro = `${btn} border-navy`;
const btnRojo = `${btn} border-red text-red`;
const plegable = "con-flecha flex min-h-11 cursor-pointer items-center text-sm font-extrabold";

export default async function Reservaciones({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ver?: string }> }) {
  const { ok, error, ver } = await searchParams;
  const verTodas = ver === "todas";
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("reservaciones")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("fecha", { ascending: false })
    .limit(200);
  const todas = (data ?? []) as Reservacion[];
  const ids = [...new Set(todas.map((r) => r.residente_id))];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));

  // Mismo criterio que el bloqueo: cuotas vencidas de meses anteriores (sin fondo de reserva ni el mes en curso)
  const unidades = [...new Set(todas.map((r) => r.unidad).filter((u): u is string => !!u))];
  const hoy = hoyISO();
  const { data: cuotas } = unidades.length
    ? await supabase.from("cuotas").select("unidad, monto, recargo, monto_pagado").eq("condominio_id", condominioId).in("unidad", unidades).in("estado", ["pendiente", "vencida"]).neq("tipo", "fondo_reserva").lt("vence", hoy).lt("periodo", `${hoy.slice(0, 7)}-01`)
    : { data: [] };
  const adeudo = new Map<string, number>();
  for (const c of cuotas ?? []) {
    const saldo = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
    if (saldo > 0.009) adeudo.set(c.unidad as string, (adeudo.get(c.unidad as string) ?? 0) + saldo);
  }

  const idsCuota = todas.map((r) => r.cuota_id).filter((c): c is string => !!c);
  const idsSaldo = todas.map((r) => r.saldo_favor_id).filter((c): c is string => !!c);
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

  /** Lo que el administrador tiene pendiente con una reservación: aprobar, responder una cancelación o resolver dinero. */
  const porAtender = (r: Reservacion) => {
    const c = r.cuota_id ? cuotaDe.get(r.cuota_id) : null;
    const pagada = c ? c.estado === "pagada" : true;
    const porDevolver = r.saldo_favor_id ? (saldoDe.get(r.saldo_favor_id) ?? 0) : 0;
    if (r.estado === "solicitada" || pideCancelar(r)) return true;
    if (c && !activa(r) && !r.reembolso_estado && c.estado !== "cancelada" && Number(c.monto_pagado) > 0) return true;
    if (!r.reembolso_estado && r.estado === "aprobada" && pagada && Number(r.reembolso) > 0 && r.fecha <= hoy) return true;
    return r.reembolso_estado === "autorizado" && !r.reembolso_devuelto_en && porDevolver > 0.009;
  };
  const pendientes = todas.filter(porAtender);
  // Primero lo que viene, de lo más cercano a lo más lejano; después lo que ya pasó, de lo más reciente a lo más antiguo.
  const cercania = (a: Reservacion, b: Reservacion) => (a.fecha >= hoy) !== (b.fecha >= hoy) ? (a.fecha >= hoy ? -1 : 1) : a.fecha >= hoy ? a.fecha.localeCompare(b.fecha) : b.fecha.localeCompare(a.fecha);
  const lista = [...(verTodas ? todas : pendientes)].sort(cercania);

  const estadoDe = (r: Reservacion) => (
    <div>
      <Etiqueta tono={TONO[r.estado]}>{NOMBRE[r.estado] ?? r.estado}</Etiqueta>
      {pideCancelar(r) && (
        <span className="mt-1 block">
          <Etiqueta tono="rojo">Pide cancelar</Etiqueta>
          {r.cancelacion_motivo && <span className="mt-1 block text-xs text-mute">{r.cancelacion_motivo}</span>}
        </span>
      )}
    </div>
  );

  const firmaDe = (r: Reservacion) =>
    r.reglamento_firmado_en ? (
      <span className="mt-1 block text-xs text-mute [overflow-wrap:anywhere]">
        Firmó de enterado «{r.reglamento_titulo}»: {r.reglamento_firma} · {fechaHora(r.reglamento_firmado_en)}
      </span>
    ) : null;

  /** De quién es: la Mesa Directiva (con el motivo y quién lo apartó) o el residente. */
  const quien = (r: Reservacion) => (r.mesa_directiva ? "Mesa Directiva" : (nombres.get(r.residente_id) ?? "—"));
  const detalleMesa = (r: Reservacion) =>
    r.mesa_directiva ? (
      <span className="mt-1 block text-xs text-mute [overflow-wrap:anywhere]">
        {r.motivo ? `${r.motivo} · ` : ""}Lo apartó {nombres.get(r.residente_id) ?? "un administrador"} · sin cuota
      </span>
    ) : null;

  const cuotasDe = (r: Reservacion) =>
    !r.unidad ? null : adeudo.has(r.unidad) ? (
      <div>
        <Etiqueta tono="rojo">Con adeudo</Etiqueta>
        <span className="mt-1 block text-xs text-mute">{mxn(adeudo.get(r.unidad) ?? 0)} vencido</span>
      </div>
    ) : (
      <Etiqueta tono="verde">Al corriente</Etiqueta>
    );

  /** Cuota de la reservación y lo que falta decidir sobre su reembolso. Devuelve null si no hay nada que mostrar. */
  const cuotaYReembolso = (r: Reservacion) => {
    const c = r.cuota_id ? cuotaDe.get(r.cuota_id) : null;
    // Reservaciones anteriores a la cuota automática: sin cuota en el sistema, pero pueden tener reembolso asignado.
    if (!c && !(Number(r.reembolso) > 0)) return null;
    const saldo = c ? Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado) : 0;
    const pagada = c ? c.estado === "pagada" : true;
    const porDevolver = r.saldo_favor_id ? (saldoDe.get(r.saldo_favor_id) ?? 0) : 0;
    return (
      <div className="space-y-2 text-left md:min-w-56">
        {!c ? (
          <div>
            <Etiqueta tono="gris">Cuota pagada antes del sistema</Etiqueta>
            <span className="mt-1 block text-xs text-mute">Reembolsable {mxn(Number(r.reembolso))}</span>
          </div>
        ) : (
          <div>
            <Etiqueta tono={pagada ? "verde" : c.estado === "cancelada" ? "gris" : "ambar"}>{pagada ? "Cuota pagada" : c.estado === "cancelada" ? "Cuota cancelada" : "Cuota por cobrar"}</Etiqueta>
            <span className="mt-1 block text-xs text-mute">
              {mxn(Number(c.monto))}
              {!pagada && c.estado !== "cancelada" && Number(c.monto_pagado) > 0 ? ` · faltan ${mxn(saldo)}` : ""}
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
            <summary className={plegable}>
              <span>Devolver el pago por cancelación</span>
            </summary>
            <form action={resolverCancelacion.bind(null, r.id)} className="mt-1 space-y-2">
              <label className="block text-sm font-semibold">
                Monto a devolver ($)
                <input name="monto" type="number" inputMode="decimal" min={0} max={Number(c.monto_pagado)} step="0.01" required defaultValue={Number(c.monto_pagado)} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Motivo (obligatorio si no devuelves todo)
                <input name="motivo" maxLength={300} placeholder="Ej. Penalización por cancelar con menos de 5 días" className={campo} />
              </label>
              <div className="grid grid-cols-2 gap-2 md:flex">
                <BotonEnvio className={btnVerde} pendiente="Guardando…">
                  Autorizar devolución
                </BotonEnvio>
                <BotonDecision name="decision" value="retener" className={btnRojo} mensaje={`¿No devolver nada del pago de ${mxn(Number(c.monto_pagado))}? Esta decisión no se puede deshacer.`}>
                  No devolver
                </BotonDecision>
              </div>
              <p className="text-xs text-mute">Lo autorizado queda como saldo a favor de la unidad; después registras aquí mismo la devolución del dinero.</p>
            </form>
          </details>
        )}
        {(r.reembolso_estado || (r.estado === "aprobada" && pagada && Number(r.reembolso) > 0 && r.fecha <= hoy)) &&
          (r.reembolso_estado === "retenido" ? (
            <p className="text-sm font-semibold text-red">Reembolso retenido{r.reembolso_motivo ? `: ${r.reembolso_motivo}` : "."}</p>
          ) : r.reembolso_estado === "autorizado" ? (
            r.reembolso_devuelto_en ? (
              <p className="text-sm font-semibold">
                Devueltos {mxn(Number(r.reembolso_devuelto))} el {fechaCorta(r.reembolso_devuelto_en)}.
              </p>
            ) : porDevolver <= 0.009 ? (
              <p className="text-sm font-semibold">Reembolso de {mxn(Number(r.reembolso_autorizado))} autorizado; el saldo a favor ya se aplicó a otras cuotas de la unidad.</p>
            ) : (
              <details>
                <summary className={plegable}>
                  <span>Saldo a favor {mxn(porDevolver)} · registrar devolución</span>
                </summary>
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
                        <option key={k.id} value={k.id} disabled={cuentaDeshabilitada(k.nombre)}>
                          {k.nombre}
                          {cuentaDeshabilitada(k.nombre) ? " (deshabilitada)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    Referencia
                    <input name="referencia" maxLength={80} placeholder="Folio o clave de la transferencia" className={campo} />
                  </label>
                  <BotonConfirmar mensaje={`¿Registrar que se devolvieron ${mxn(porDevolver)} a la unidad ${r.unidad ?? ""}? Sale de la cuenta y se resta de los ingresos.`} className="min-h-11 w-full border-2 border-navy bg-green px-3 py-1 font-extrabold text-tinta-fija">
                    Registrar devolución de {mxn(porDevolver)}
                  </BotonConfirmar>
                </form>
              </details>
            )
          ) : (
            <details open={!!r.entrega_reportada_en}>
              <summary className={plegable}>
                <span>{r.entrega_reportada_en ? "Entrega reportada · revisar" : "Sin reporte de entrega · revisar"}</span>
              </summary>
              {r.entrega_reportada_en && (
                <p className="text-xs text-mute">
                  Reportada el {fechaCorta(r.entrega_reportada_en)}
                  {r.entrega_nota ? ` · «${r.entrega_nota}»` : ""}
                </p>
              )}
              <form action={resolverEntrega.bind(null, r.id)} className="mt-1 space-y-2">
                <label className="block text-sm font-semibold">
                  Reembolso a autorizar ($)
                  <input name="monto" type="number" inputMode="decimal" min={0} max={Number(r.reembolso)} step="0.01" required defaultValue={Number(r.reembolso)} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Motivo (obligatorio si retienes una parte o todo)
                  <input name="motivo" maxLength={300} placeholder="Ej. Daño en mobiliario" className={campo} />
                </label>
                <div className="grid grid-cols-2 gap-2 md:flex">
                  <BotonEnvio className={btnVerde} pendiente="Guardando…">
                    Autorizar reembolso
                  </BotonEnvio>
                  <BotonDecision name="decision" value="retener" className={btnRojo} mensaje={`¿Retener todo el reembolso de ${mxn(Number(r.reembolso))}? Esta decisión no se puede deshacer.`}>
                    Retener todo
                  </BotonDecision>
                </div>
              </form>
            </details>
          ))}
      </div>
    );
  };

  const acciones = (r: Reservacion) => {
    const cuando = `${r.area} del ${fechaCorta(`${r.fecha}T12:00:00`)}`;
    const hayBotones = (r.estado === "solicitada" && !pideCancelar(r)) || (r.estado === "aprobada" && r.fecha >= hoy) || pideCancelar(r);
    if (!hayBotones && !activa(r)) return null;
    return (
      <div className="text-left">
        {hayBotones && (
          <div className="grid gap-2 md:flex md:flex-wrap">
            {r.estado === "solicitada" && !pideCancelar(r) && (
              <>
                <form action={resolverReservacion.bind(null, r.id, "aprobada")}>
                  <BotonEnvio className={btnVerde} pendiente="Aprobando…">
                    Aprobar
                  </BotonEnvio>
                </form>
                <form action={resolverReservacion.bind(null, r.id, "rechazada")}>
                  <BotonConfirmar className={btnNeutro} mensaje={`¿Rechazar el apartado de ${cuando}? Se le avisa al residente.`}>
                    Rechazar
                  </BotonConfirmar>
                </form>
              </>
            )}
            {pideCancelar(r) && (
              <form action={mantenerReservacion.bind(null, r.id)}>
                <BotonEnvio className={btnNeutro} pendiente="Guardando…">
                  Mantener la reservación
                </BotonEnvio>
              </form>
            )}
            {/* Un apartado por aprobar se aprueba o se rechaza; cancelar es para lo ya aprobado o cuando el residente lo pide. */}
            {((r.estado === "aprobada" && r.fecha >= hoy) || pideCancelar(r)) && (
              <form action={cancelarReservacion.bind(null, r.id)}>
                <BotonConfirmar mensaje={`¿Cancelar la reservación de ${cuando}?`} className={btnRojo}>
                  Cancelar reservación
                </BotonConfirmar>
              </form>
            )}
          </div>
        )}
        {activa(r) && (
          <details className="mt-2">
            <summary className={plegable}>
              <span>Editar</span>
            </summary>
            <form key={`${r.area}|${r.fecha}|${r.horario}|${r.estado}`} action={editarReservacion.bind(null, r.id)} className="space-y-2 md:min-w-52">
              {r.mesa_directiva ? (
                <input type="hidden" name="estado" value="aprobada" />
              ) : (
                <label className="block text-sm font-semibold">
                  Tipo
                  <select key={r.estado} name="estado" defaultValue={r.estado} className={campo}>
                    <option value="solicitada">Apartado (por aprobar)</option>
                    <option value="aprobada">Reservación confirmada</option>
                  </select>
                </label>
              )}
              <label className="block text-sm font-semibold">
                Área
                <select key={r.area} name="area" defaultValue={r.area} className={campo}>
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
              <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija">Guardar cambios</BotonEnvio>
            </form>
          </details>
        )}
      </div>
    );
  };

  const vacio = verTodas ? "Aún no hay reservaciones." : "No hay reservaciones por atender.";
  const pestana = (activaAhora: boolean) => `flex min-h-11 flex-1 items-center justify-center border-2 border-navy px-3 text-sm font-extrabold sm:flex-none ${activaAhora ? "bg-green text-tinta-fija" : "bg-surface"}`;

  return (
    <>
      <Titulo>Reservaciones</Titulo>
      <Aviso ok={ok} error={error} />
      <div className="mb-5">
        <CalendarioReservas reservas={ocupadas} hoy={hoy} />
      </div>

      {nombresAreas.length > 0 && (
        <details className="mb-5 border-2 border-navy bg-surface p-3">
          <summary className={plegable}>
            <span>Apartar para la Mesa Directiva</span>
          </summary>
          <form action={apartarMesaDirectiva} className="mt-2 grid gap-3 md:grid-cols-2">
            <p className="text-sm text-mute md:col-span-2">Para juntas y eventos del condominio: sin cuota y sin firmar el reglamento. Queda reservado al guardarlo y ocupa el lugar todo el día. Los vecinos ven la fecha como reservada, con el horario; no se envía ningún aviso.</p>
            <label className="block text-sm font-semibold">
              Lugar
              <select name="area" required className={campo}>
                {nombresAreas.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Para qué
              <input name="motivo" required maxLength={80} placeholder="Ej. Junta informativa" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Fecha
              <input name="fecha" type="date" required min={hoy} className={campo} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">
                De las
                <input name="horario_de" type="time" required className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                A las
                <input name="horario_a" type="time" required className={campo} />
              </label>
            </div>
            <BotonEnvio className={`${btnVerde} md:col-span-2 md:justify-self-start`} pendiente="Apartando…">
              Apartar sin cuota
            </BotonEnvio>
          </form>
        </details>
      )}

      <nav aria-label="Qué reservaciones ver" className="mb-4 flex gap-2">
        <Link href="/admin/reservaciones" aria-current={!verTodas ? "page" : undefined} className={pestana(!verTodas)}>
          Por atender ({pendientes.length})
        </Link>
        <Link href="/admin/reservaciones?ver=todas" aria-current={verTodas ? "page" : undefined} className={pestana(verTodas)}>
          Todas ({todas.length})
        </Link>
      </nav>

      {/* Celular: un renglón por reservación; al tocarlo aparecen sus datos y acciones. */}
      <div className="md:hidden">
        {lista.length ? (
          <Renglones>
            {lista.map((r) => (
              <Renglon
                key={r.id}
                titulo={r.area}
                detalle={[fechaCorta(`${r.fecha}T12:00:00`), r.unidad ? `unidad ${r.unidad}` : quien(r)].filter(Boolean).join(" · ")}
                estado={pideCancelar(r) ? <Etiqueta tono="rojo">Pide cancelar</Etiqueta> : <Etiqueta tono={TONO[r.estado]}>{NOMBRE[r.estado] ?? r.estado}</Etiqueta>}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <span className="font-semibold">{quien(r)}</span>
                      {r.horario ? <span className="text-mute"> · {r.horario}</span> : ""}
                    </p>
                    {cuotasDe(r)}
                  </div>
                  {pideCancelar(r) && r.cancelacion_motivo && <p className="text-mute">Motivo: {r.cancelacion_motivo}</p>}
                  {detalleMesa(r)}
                  {firmaDe(r)}
                  {cuotaYReembolso(r)}
                  {acciones(r)}
                </div>
              </Renglon>
            ))}
          </Renglones>
        ) : (
          <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{vacio}</p>
        )}
      </div>

      <div className="hidden md:block">
        <Tabla columnas={["Área", "Quién reservó", "Cuotas", "Fecha", "Horario", "Estado", "Cuota y reembolso", "Acciones"]} vacio={vacio}>
          {lista.map((r) => (
            <tr key={r.id}>
              <td className={`${celda} font-extrabold`}>{r.area}</td>
              <td className={celda}>
                <div>
                  <span className="font-semibold">{quien(r)}</span>
                  {detalleMesa(r)}
                  {r.unidad && <span className="block text-xs text-mute">Unidad {r.unidad}</span>}
                  {firmaDe(r)}
                </div>
              </td>
              <td className={celda}>{cuotasDe(r) ?? "—"}</td>
              <td className={celda}>{fechaCorta(`${r.fecha}T12:00:00`)}</td>
              <td className={celda}>{r.horario ?? "—"}</td>
              <td className={celda}>{estadoDe(r)}</td>
              <td className={celda}>{cuotaYReembolso(r) ?? "—"}</td>
              <td className={celda}>{acciones(r)}</td>
            </tr>
          ))}
        </Tabla>
      </div>
    </>
  );
}
