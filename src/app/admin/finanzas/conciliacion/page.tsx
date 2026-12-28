import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { sugerir, type Candidato } from "@/lib/conciliacion";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { conciliarMovimiento, conciliarSeleccion, deshacerMovimiento, ignorarMovimiento, importarEstadoBancario } from "../../conciliacion-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, enlaceTactil, Etiqueta, Titulo } from "../../ui";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Conciliación bancaria · Administración" };

export const maxDuration = 60;

export default async function Conciliacion({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; cuenta?: string; ver?: string }> }) {
  const { ok, error, cuenta: cuentaParam, ver } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: cuentas } = await supabase.from("cuentas").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).eq("tipo", "banco").order("nombre");
  const cuentaId = cuentaParam && (cuentas ?? []).some((c) => c.id === cuentaParam) ? cuentaParam : (cuentas ?? [])[0]?.id;
  const estado = ver === "conciliados" ? "conciliado" : ver === "ignorados" ? "ignorado" : "pendiente";

  const { data: movs } = cuentaId
    ? await supabase.from("movimientos_banco").select("id, fecha, descripcion, referencia, monto, saldo, estado, nota, abono_id, gasto_id, ingreso_id").eq("condominio_id", condominioId).eq("cuenta_id", cuentaId).eq("estado", estado).order("fecha", { ascending: false }).limit(300)
    : { data: [] };
  const lista = movs ?? [];
  const { data: conteos } = cuentaId ? await supabase.from("movimientos_banco").select("estado, monto").eq("condominio_id", condominioId).eq("cuenta_id", cuentaId) : { data: [] };
  const n = (e: string) => (conteos ?? []).filter((c) => c.estado === e).length;
  const pendienteDep = (conteos ?? []).filter((c) => c.estado === "pendiente" && Number(c.monto) > 0).reduce((s, c) => s + Number(c.monto), 0);
  const pendienteRet = (conteos ?? []).filter((c) => c.estado === "pendiente" && Number(c.monto) < 0).reduce((s, c) => s + Math.abs(Number(c.monto)), 0);

  // Candidatos: pagos, ingresos y gastos registrados que aún no están ligados a un movimiento del banco
  const desde = lista.length ? lista.reduce((m, x) => (x.fecha < m ? x.fecha : m), lista[0].fecha) : "2100-01-01";
  const [{ data: abonos }, { data: ingresos }, { data: gastos }, { data: ligados }, { data: cuotasInfo }] = estado === "pendiente" && lista.length
    ? await Promise.all([
        supabase.from("abonos").select("id, fecha, monto, folio, cuota_id").eq("condominio_id", condominioId).eq("sin_ingreso", false).gte("fecha", new Date(Date.parse(desde) - 15 * 86400000).toISOString().slice(0, 10)),
        supabase.from("ingresos_varios").select("id, fecha, monto, concepto").eq("condominio_id", condominioId).gte("fecha", new Date(Date.parse(desde) - 15 * 86400000).toISOString().slice(0, 10)),
        supabase.from("gastos").select("id, fecha, pagado_en, monto, concepto").eq("condominio_id", condominioId).neq("estado", "rechazado").gte("fecha", new Date(Date.parse(desde) - 30 * 86400000).toISOString().slice(0, 10)),
        supabase.from("movimientos_banco").select("abono_id, gasto_id, ingreso_id").eq("condominio_id", condominioId).eq("estado", "conciliado"),
        supabase.from("cuotas").select("id, unidad"),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const usados = new Set((ligados ?? []).flatMap((l) => [l.abono_id, l.gasto_id, l.ingreso_id]).filter(Boolean) as string[]);
  const unidadDe = new Map((cuotasInfo ?? []).map((c) => [c.id as string, c.unidad as string]));
  const depositos: Candidato[] = [
    ...(abonos ?? []).filter((a) => !usados.has(a.id)).map((a) => ({ tipo: "abono" as const, id: a.id, etiqueta: `Pago ${a.folio} · unidad ${unidadDe.get(a.cuota_id) ?? "?"}`, monto: Number(a.monto), fecha: a.fecha })),
    ...(ingresos ?? []).filter((i) => !usados.has(i.id)).map((i) => ({ tipo: "ingreso" as const, id: i.id, etiqueta: `Ingreso: ${i.concepto}`, monto: Number(i.monto), fecha: i.fecha })),
  ];
  const retiros: Candidato[] = (gastos ?? []).filter((g) => !usados.has(g.id)).map((g) => ({ tipo: "gasto" as const, id: g.id, etiqueta: `Gasto: ${g.concepto}`, monto: Number(g.monto), fecha: g.pagado_en ?? g.fecha }));

  return (
    <>
      <Titulo>Conciliación bancaria</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Sube el estado de cuenta de tu banco (CSV o Excel) y cruza cada depósito con un pago registrado, y cada retiro con un gasto. Lo que no cuadre queda pendiente para revisar: un depósito sin pago registrado, o un pago registrado que nunca llegó al banco.
      </p>

      {(cuentas ?? []).length === 0 ? (
        <p className="border-2 border-navy bg-surface p-6 text-center text-mute">Primero crea una cuenta bancaria en Finanzas → Cuentas.</p>
      ) : (
        <>
          <form action={importarEstadoBancario} className="mb-6 grid max-w-3xl gap-3 border-2 border-navy bg-surface p-4 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
            <label className="block text-sm font-semibold">
              Cuenta
              <select name="cuenta" defaultValue={cuentaId} className={campo}>
                {(cuentas ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Estado de cuenta (PDF de BBVA, CSV o .xlsx)
              <input name="archivo" type="file" accept=".pdf,.csv,.txt,.xlsx" required className={campo} />
            </label>
            <BotonEnvio className={botonPrimario} pendiente="Leyendo…">
              Cargar
            </BotonEnvio>
          </form>

          <nav className="mb-4 flex flex-wrap gap-2" aria-label="Cuenta">
            {(cuentas ?? []).map((c) => (
              <Link key={c.id} href={`/admin/finanzas/conciliacion?cuenta=${c.id}`} aria-current={c.id === cuentaId ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${c.id === cuentaId ? "bg-green text-tinta-fija" : "bg-surface"}`}>
                {c.nombre}
              </Link>
            ))}
          </nav>

          <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[
              ["Pendientes", n("pendiente")],
              ["Depósitos sin conciliar", mxn(pendienteDep)],
              ["Retiros sin conciliar", mxn(pendienteRet)],
              ["Conciliados", n("conciliado")],
            ].map(([e, v]) => (
              <div key={String(e)} className="border-2 border-navy bg-surface p-4">
                <p className="text-sm font-semibold text-mute">{e}</p>
                <p className="text-xl font-extrabold">{v}</p>
              </div>
            ))}
          </div>

          {lista.length >= 300 && <p className="mb-2 text-sm text-mute">Se muestran los 300 movimientos más recientes; concilia o descarta algunos para ver los anteriores.</p>}
          <nav className="mb-4 flex gap-2" aria-label="Estado">
            {[["", "Pendientes"], ["conciliados", "Conciliados"], ["ignorados", "No aplican"]].map(([k, v]) => (
              <Link key={k} href={`/admin/finanzas/conciliacion?cuenta=${cuentaId}${k ? `&ver=${k}` : ""}`} aria-current={(ver ?? "") === k ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${(ver ?? "") === k ? "bg-green text-tinta-fija shadow-[inset_0_-4px_0_var(--tinta-fija)]" : "bg-surface"}`}>
                {v}
              </Link>
            ))}
          </nav>

          {lista.length === 0 && <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{estado === "pendiente" ? "No hay movimientos pendientes. Carga el estado de cuenta del banco para empezar." : "Nada por aquí."}</p>}

          <Renglones className={lista.length ? "" : "hidden"}>
            {lista.map((m) => {
              const monto = Number(m.monto);
              const cand = monto > 0 ? depositos : retiros;
              const sug = estado === "pendiente" ? sugerir(m, cand, monto > 0 ? 5 : 10) : [];
              const otros = estado === "pendiente" ? cand.filter((c) => Math.abs(Date.parse(`${c.fecha}T12:00:00Z`) - Date.parse(`${m.fecha}T12:00:00Z`)) <= 30 * 86400000 && !sug.includes(c)).slice(0, 40) : [];
              return (
                <Renglon
                  key={m.id}
                  titulo={m.descripcion ?? "Sin descripción"}
                  detalle={`${monto > 0 ? "Depósito" : "Retiro"} · ${fechaCorta(`${m.fecha}T12:00:00`)}`}
                  valor={<span className={monto < 0 ? "text-red" : ""}>{mxn(Math.abs(monto))}</span>}
                  estado={estado === "conciliado" ? <Etiqueta tono="verde">Conciliado</Etiqueta> : estado === "pendiente" && sug.length > 0 ? <Etiqueta tono="azul">Hay sugerencia</Etiqueta> : undefined}
                >
                  {(m.referencia || m.nota || estado !== "pendiente") && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        {m.referencia && <p className="text-mute [overflow-wrap:anywhere]">Referencia {m.referencia}</p>}
                        {m.nota && <p>«{m.nota}»</p>}
                      </div>
                      {estado !== "pendiente" && (
                        <form action={deshacerMovimiento.bind(null, m.id, cuentaId!)}>
                          <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold" mensaje="¿Regresar este movimiento a pendientes?">
                            Deshacer
                          </BotonConfirmar>
                        </form>
                      )}
                    </div>
                  )}

                  {estado === "pendiente" && (
                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <div className="space-y-2">
                        {sug.length > 0 ? (
                          sug.slice(0, 3).map((s) => (
                            <form key={s.id} action={conciliarMovimiento.bind(null, m.id, s.tipo, s.id, cuentaId!)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-green-soft p-2 text-sm">
                              <span>
                                Sugerido: <strong>{s.etiqueta}</strong> · {fechaCorta(`${s.fecha}T12:00:00`)}
                              </span>
                              <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-3 font-extrabold text-tinta-fija" pendiente="…">
                                Conciliar
                              </BotonEnvio>
                            </form>
                          ))
                        ) : (
                          <p className="text-sm text-mute">{monto > 0 ? "No hay un pago registrado con ese monto y fecha." : "No hay un gasto registrado con ese monto y fecha."}</p>
                        )}
                        {otros.length > 0 && (
                          <form action={conciliarSeleccion.bind(null, m.id, cuentaId!)} className="flex flex-wrap items-center gap-2 text-sm">
                            <select name="destino" required defaultValue="" aria-label="Conciliar con otro movimiento" className="min-h-11 rounded-lg border border-line bg-bg px-2">
                              <option value="" disabled>
                                Conciliar con otro…
                              </option>
                              {otros.map((o) => (
                                <option key={o.id} value={`${o.tipo}:${o.id}`}>
                                  {o.etiqueta} · {mxn(o.monto)} · {fechaCorta(`${o.fecha}T12:00:00`)}
                                </option>
                              ))}
                            </select>
                            <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 font-semibold" pendiente="…">
                              Conciliar
                            </BotonEnvio>
                          </form>
                        )}
                        {monto > 0 && (
                          <p className="text-xs text-mute">
                            ¿Falta el pago? Regístralo en <Link href="/admin/cobranza" className={enlaceTactil}>Cobranza</Link> o confirma el aviso del residente en <Link href="/admin/cobranza/avisos" className={enlaceTactil}>Avisos de pago</Link> y vuelve aquí.
                          </p>
                        )}
                      </div>
                      <form action={ignorarMovimiento.bind(null, m.id, cuentaId!)} className="flex flex-wrap items-center gap-2 text-sm">
                        <input name="nota" placeholder="Por qué no aplica (comisión, interés…)" aria-label="Motivo" className="min-h-11 flex-1 rounded-lg border border-line bg-bg px-3" />
                        <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold" mensaje="¿Marcar este movimiento como no aplicable?">
                          No aplica
                        </BotonConfirmar>
                      </form>
                    </div>
                  )}
                </Renglon>
              );
            })}
          </Renglones>
        </>
      )}
    </>
  );
}
