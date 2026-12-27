import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { alternarActivo, alternarProgramado, cambiarEstadoOrden, cerrarOrden, crearActivo, crearOrden, crearProgramado } from "../mantenimiento-acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Mantenimiento · Administración" };

const VISTAS: [string, string][] = [["ordenes", "Órdenes de trabajo"], ["programados", "Programados"], ["activos", "Activos"], ["proveedores", "Proveedores"]];
const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };
const CATEGORIAS: Record<string, string> = { alberca: "Alberca", elevador: "Elevador", bomba: "Bomba de agua", jardin: "Jardín", seguridad: "Seguridad", electrico: "Eléctrico", otro: "Otro" };

const ESTADO_ORDEN: Record<string, string> = { abierta: "Abierta", en_proceso: "En proceso", hecha: "Hecha", cancelada: "Cancelada" };

export default async function Mantenimiento({ searchParams }: { searchParams: Promise<{ vista?: string; ok?: string; error?: string; ver?: string }> }) {
  const { vista: v, ok, error, ver } = await searchParams;
  const vista = VISTAS.some(([k]) => k === v) ? (v as string) : "ordenes";
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();

  const [{ data: ordenes }, { data: activos }, { data: programados }, { data: incidencias }] = await Promise.all([
    supabase.from("ordenes_trabajo").select("*").eq("condominio_id", condominioId).order("fecha_programada", { ascending: true, nullsFirst: false }).limit(300),
    supabase.from("activos").select("*").eq("condominio_id", condominioId).order("nombre"),
    supabase.from("mantenimientos_programados").select("*").eq("condominio_id", condominioId).order("proxima"),
    supabase.from("incidencias").select("id, categoria, ubicacion").eq("condominio_id", condominioId).not("estado", "in", "(resuelta,cerrada)").limit(50),
  ]);
  const nombreActivo = new Map((activos ?? []).map((a) => [a.id as string, a.nombre as string]));
  const todas = ordenes ?? [];
  const historial = ver === "historial";
  const abiertas = todas.filter((o) => o.estado === "abierta" || o.estado === "en_proceso");
  const lista = historial ? todas.filter((o) => o.estado === "hecha" || o.estado === "cancelada").reverse() : abiertas;
  const vencidas = abiertas.filter((o) => o.fecha_programada && o.fecha_programada < hoy).length;

  // Evaluación de proveedores a partir de las órdenes cerradas
  const porProveedor = new Map<string, { n: number; total: number; cal: number[]; costo: number }>();
  for (const o of todas.filter((x) => x.estado === "hecha" && x.proveedor)) {
    const p = porProveedor.get(o.proveedor as string) ?? { n: 0, total: 0, cal: [], costo: 0 };
    p.n++;
    p.costo += Number(o.costo_real ?? 0);
    if (o.calificacion) p.cal.push(Number(o.calificacion));
    porProveedor.set(o.proveedor as string, p);
  }

  return (
    <>
      <Titulo>Mantenimiento</Titulo>
      <Aviso ok={ok} error={error} />
      <nav className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Secciones">
        {VISTAS.map(([k, t]) => (
          <Link key={k} href={`/admin/mantenimiento?vista=${k}`} aria-current={vista === k ? "page" : undefined} className={`flex min-h-11 items-center justify-center rounded-lg border border-line px-3 text-sm font-semibold ${vista === k ? "bg-green text-tinta-fija" : "bg-surface"}`}>
            {t}
            {k === "ordenes" && abiertas.length > 0 ? ` (${abiertas.length})` : ""}
          </Link>
        ))}
      </nav>

      {vista === "ordenes" && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <div className="border-2 border-navy bg-surface p-4">
              <p className="text-sm font-semibold text-mute">Órdenes abiertas</p>
              <p className="text-3xl font-extrabold">{abiertas.length}</p>
            </div>
            <div className="border-2 border-navy bg-surface p-4">
              <p className="text-sm font-semibold text-mute">Vencidas (pasó su fecha)</p>
              <p className={`text-3xl font-extrabold ${vencidas ? "text-red" : ""}`}>{vencidas}</p>
            </div>
            <div className="col-span-2 border-2 border-navy bg-surface p-4 sm:col-span-1">
              <p className="text-sm font-semibold text-mute">Costo estimado abierto</p>
              <p className="text-3xl font-extrabold">{mxn(abiertas.reduce((s, o) => s + Number(o.costo_estimado ?? 0), 0))}</p>
            </div>
          </div>

          <details className="mb-6 border-2 border-navy bg-surface" open={abiertas.length === 0}>
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
              <span>Nueva orden de trabajo</span>
            </summary>
            <form action={crearOrden} className="grid gap-3 border-t border-line p-4 md:grid-cols-3">
              <label className="block text-sm font-semibold md:col-span-2">
                ¿Qué hay que hacer?
                <input name="titulo" required placeholder="Reparar bomba de la cisterna" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Prioridad
                <select name="prioridad" defaultValue="media" className={campo}>
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Activo
                <select name="activo" defaultValue="" className={campo}>
                  <option value="">Sin activo</option>
                  {(activos ?? []).filter((a) => a.activo).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Fecha programada
                <input name="fecha_programada" type="date" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Proveedor
                <input name="proveedor" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Costo estimado
                <input name="costo_estimado" type="number" inputMode="decimal" min={0} step="0.01" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Incidencia relacionada
                <select name="incidencia" defaultValue="" className={campo}>
                  <option value="">Ninguna</option>
                  {(incidencias ?? []).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.categoria} · {i.ubicacion}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold md:col-span-3">
                Detalle
                <input name="descripcion" className={campo} />
              </label>
              <BotonEnvio className={`${botonPrimario} md:justify-self-start`} pendiente="Creando…">
                Crear orden
              </BotonEnvio>
            </form>
          </details>

          <nav className="mb-3 flex gap-2" aria-label="Estado">
            <Link href="/admin/mantenimiento?vista=ordenes" className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${!historial ? "bg-green text-tinta-fija" : "bg-surface"}`}>
              Abiertas
            </Link>
            <Link href="/admin/mantenimiento?vista=ordenes&ver=historial" className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${historial ? "bg-green text-tinta-fija" : "bg-surface"}`}>
              Historial
            </Link>
          </nav>

          {lista.length === 0 && <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{historial ? "Aún no hay órdenes cerradas." : "No hay órdenes abiertas."}</p>}
          {lista.length > 0 && (
          <Renglones>
            {lista.map((o) => {
              const atrasada = !!o.fecha_programada && o.fecha_programada < hoy && (o.estado === "abierta" || o.estado === "en_proceso");
              return (
              <Renglon
                key={o.id}
                abierto={lista.length === 1}
                titulo={o.titulo}
                detalle={o.fecha_programada ? `${atrasada ? "Era para el" : "Programada"} ${fechaCorta(`${o.fecha_programada}T12:00:00`)}` : "Sin fecha"}
                estado={
                  atrasada ? <Etiqueta tono="rojo">Vencida</Etiqueta>
                  : <Etiqueta tono={o.estado === "hecha" ? "verde" : o.estado === "cancelada" ? "gris" : o.estado === "en_proceso" ? "azul" : "ambar"}>{ESTADO_ORDEN[o.estado] ?? o.estado}</Etiqueta>
                }
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-mute">
                      {[o.activo_id ? (nombreActivo.get(o.activo_id) ?? "Activo") : null, o.proveedor, o.costo_estimado ? `estimado ${mxn(Number(o.costo_estimado))}` : null, o.programado_id ? "creada automáticamente" : null].filter(Boolean).join(" · ") || "Sin activo ni proveedor"}
                    </p>
                    {o.descripcion && <p className="mt-1 text-sm">{o.descripcion}</p>}
                    {o.estado === "hecha" && (
                      <p className="mt-1 text-sm">
                        Cerrada {o.fecha_cierre ? fechaCorta(`${o.fecha_cierre}T12:00:00`) : ""}
                        {o.costo_real ? ` · costo ${mxn(Number(o.costo_real))}` : ""}
                        {o.calificacion ? ` · ${"★".repeat(o.calificacion)}${"☆".repeat(5 - o.calificacion)}` : ""}
                        {o.comentario_cierre ? ` · «${o.comentario_cierre}»` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Etiqueta tono={PRIORIDAD[o.prioridad]}>Prioridad {o.prioridad}</Etiqueta>
                    {atrasada && <Etiqueta tono={o.estado === "en_proceso" ? "azul" : "ambar"}>{ESTADO_ORDEN[o.estado]}</Etiqueta>}
                  </div>
                </div>
                {(o.estado === "abierta" || o.estado === "en_proceso") && (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {o.estado === "abierta" && (
                      <form action={cambiarEstadoOrden.bind(null, o.id, "en_proceso")}>
                        <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 font-semibold" pendiente="…">
                          Iniciar
                        </BotonEnvio>
                      </form>
                    )}
                    <form action={cambiarEstadoOrden.bind(null, o.id, "cancelada")}>
                      <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold text-red" mensaje="¿Cancelar esta orden?">
                        Cancelar
                      </BotonConfirmar>
                    </form>
                    <details className="flex-1 basis-full">
                      <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-semibold">
                        <span>Cerrar orden…</span>
                      </summary>
                      <form action={cerrarOrden.bind(null, o.id)} className="mt-2 grid gap-3 sm:grid-cols-4 sm:items-end">
                        <label className="block text-sm font-semibold">
                          Costo real
                          <input name="costo_real" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={o.costo_estimado ?? ""} className={campo} />
                        </label>
                        <label className="block text-sm font-semibold">
                          Calificación del proveedor
                          <select name="calificacion" defaultValue="" className={campo}>
                            <option value="">Sin calificar</option>
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {"★".repeat(n)} {n}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-sm font-semibold sm:col-span-2">
                          Comentario
                          <input name="comentario" className={campo} />
                        </label>
                        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-3">
                          <input type="checkbox" name="gasto" className="size-5 accent-green" />
                          Registrar el gasto (queda pendiente de aprobación del Presidente)
                        </label>
                        <BotonEnvio className={botonPrimario} pendiente="Cerrando…">
                          Cerrar orden
                        </BotonEnvio>
                      </form>
                    </details>
                  </div>
                )}
              </Renglon>
              );
            })}
          </Renglones>
          )}
        </>
      )}

      {vista === "programados" && (
        <>
          <p className="mb-4 max-w-3xl text-sm text-mute">Mantenimientos que se repiten (fumigación, limpieza de cisterna, revisión de elevador). Cuando se acerca la fecha, el sistema crea solo la orden de trabajo y programa la siguiente.</p>
          <details className="mb-6 border-2 border-navy bg-surface" open={(programados ?? []).length === 0}>
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
              <span>Nuevo mantenimiento programado</span>
            </summary>
          <form action={crearProgramado} className="grid gap-3 border-t border-line p-4 md:grid-cols-3">
            <label className="block text-sm font-semibold md:col-span-2">
              Mantenimiento
              <input name="titulo" required placeholder="Limpieza de cisterna" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Se repite cada (días)
              <input name="cada_dias" type="number" inputMode="numeric" min={1} max={1095} required defaultValue={180} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Próxima fecha
              <input name="proxima" type="date" required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Activo
              <select name="activo" defaultValue="" className={campo}>
                <option value="">Sin activo</option>
                {(activos ?? []).filter((a) => a.activo).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Proveedor
              <input name="proveedor" className={campo} />
            </label>
            <label className="block text-sm font-semibold md:col-span-3">
              Detalle
              <input name="descripcion" className={campo} />
            </label>
            <BotonEnvio className={`${botonPrimario} md:justify-self-start`} pendiente="Guardando…">
              Programar
            </BotonEnvio>
          </form>
          </details>
          <Tabla columnas={["Mantenimiento", "Cada", "Próxima", "Proveedor", "Estado"]} vacio="Aún no hay mantenimientos programados.">
            {(programados ?? []).map((p) => (
              <tr key={p.id}>
                <FilaCorta titulo={p.titulo} detalle={`Próxima: ${fechaCorta(`${p.proxima}T12:00:00`)}`} estado={<Etiqueta tono={p.activo ? "verde" : "gris"}>{p.activo ? "Activo" : "Pausado"}</Etiqueta>} />
                <td className={celda}>
                  <div>
                    <strong>{p.titulo}</strong>
                    {p.activo_id && <span className="block text-xs text-mute">{nombreActivo.get(p.activo_id)}</span>}
                  </div>
                </td>
                <td className={celda}>{p.cada_dias} días</td>
                <td className={celda}>{fechaCorta(`${p.proxima}T12:00:00`)}</td>
                <td className={celda}>{p.proveedor ?? "—"}</td>
                <td className={celda}>
                  <form action={alternarProgramado.bind(null, p.id, !p.activo)} className="flex items-center justify-end gap-2 md:justify-start">
                    <Etiqueta tono={p.activo ? "verde" : "gris"}>{p.activo ? "Activo" : "Pausado"}</Etiqueta>
                    <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold" pendiente="…">
                      {p.activo ? "Pausar" : "Reanudar"}
                    </BotonEnvio>
                  </form>
                </td>
              </tr>
            ))}
          </Tabla>
        </>
      )}

      {vista === "activos" && (
        <>
          <details className="mb-6 border-2 border-navy bg-surface" open={(activos ?? []).length === 0}>
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
              <span>Nuevo activo</span>
            </summary>
          <form action={crearActivo} className="grid gap-3 border-t border-line p-4 md:grid-cols-4 md:items-end">
            <label className="block text-sm font-semibold md:col-span-2">
              Nombre
              <input name="nombre" required placeholder="Bomba de la cisterna" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Tipo
              <select name="categoria" defaultValue="otro" className={campo}>
                {Object.entries(CATEGORIAS).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Ubicación
              <input name="ubicacion" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Proveedor habitual
              <input name="proveedor" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Instalado el
              <input name="fecha_instalacion" type="date" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Notas
              <input name="notas" className={campo} />
            </label>
            <BotonEnvio className={botonPrimario} pendiente="…">
              Agregar activo
            </BotonEnvio>
          </form>
          </details>
          <Tabla columnas={["Activo", "Tipo", "Ubicación", "Proveedor", "Órdenes", ""]} vacio="Aún no hay activos. Agrega la alberca, el elevador, las bombas…">
            {(activos ?? []).map((a) => {
              const os = todas.filter((o) => o.activo_id === a.id);
              return (
                <tr key={a.id} className={a.activo ? "" : "opacity-60"}>
                  <FilaCorta titulo={a.nombre} detalle={[CATEGORIAS[a.categoria] ?? a.categoria, a.ubicacion].filter(Boolean).join(" · ")} estado={a.activo ? undefined : <Etiqueta tono="gris">De baja</Etiqueta>} />
                  <td className={celda}>
                    <div>
                      <strong>{a.nombre}</strong>
                      {a.notas && <span className="block text-xs text-mute">{a.notas}</span>}
                    </div>
                  </td>
                  <td className={celda}>{CATEGORIAS[a.categoria] ?? a.categoria}</td>
                  <td className={celda}>{a.ubicacion ?? "—"}</td>
                  <td className={celda}>{a.proveedor ?? "—"}</td>
                  <td className={celda}>{os.length} ({os.filter((o) => o.estado === "hecha").length} cerradas)</td>
                  <td className={celda}>
                    <form action={alternarActivo.bind(null, a.id, !a.activo)}>
                      {a.activo ? (
                        <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold" mensaje={`¿Dar de baja «${a.nombre}»? Dejará de ofrecerse en órdenes y mantenimientos nuevos; puedes reactivarlo después.`}>
                          Dar de baja
                        </BotonConfirmar>
                      ) : (
                        <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold" pendiente="…">
                          Reactivar
                        </BotonEnvio>
                      )}
                    </form>
                  </td>
                </tr>
              );
            })}
          </Tabla>
        </>
      )}

      {vista === "proveedores" && (
        <>
          <p className="mb-4 max-w-3xl text-sm text-mute">Resumen de los proveedores con trabajos cerrados: cuántos trabajos, cuánto se les ha pagado y su calificación promedio.</p>
          <Tabla columnas={["Proveedor", "Trabajos", "Costo total", "Calificación"]} vacio="Aún no hay órdenes cerradas con proveedor.">
            {[...porProveedor.entries()].sort((x, y) => y[1].n - x[1].n).map(([nombre, p]) => {
              const prom = p.cal.length ? p.cal.reduce((s, n) => s + n, 0) / p.cal.length : null;
              return (
                <tr key={nombre}>
                  <FilaCorta titulo={nombre} detalle={`${p.n} ${p.n === 1 ? "trabajo" : "trabajos"}`} valor={mxn(p.costo)} />
                  <td className={`${celda} font-semibold`}>{nombre}</td>
                  <td className={celda}>{p.n}</td>
                  <td className={celda}>{mxn(p.costo)}</td>
                  <td className={celda}>{prom ? `${prom.toFixed(1)} de 5 (${p.cal.length} calificaciones)` : "Sin calificar"}</td>
                </tr>
              );
            })}
          </Tabla>
        </>
      )}
    </>
  );
}
