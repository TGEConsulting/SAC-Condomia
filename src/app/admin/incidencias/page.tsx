import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaCorta, fechaHora, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { moduloActivo } from "@/lib/modulos";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { FotoInput } from "@/app/foto-input";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { asignarProveedor } from "../acciones";
import { cambiarEstadoIncidencia, cambiarPrioridadIncidencia, comentarIncidencia, crearIncidenciaAdmin, multarIncidencia, ordenDesdeIncidencia, reenviarRespuesta } from "../incidencias-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, Etiqueta, Titulo } from "../ui";
import { Paginacion } from "../visitas/paginacion";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Incidencias · Mesa de ayuda · Administración" };

const ESTADOS = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const ETIQUETA: Record<string, string> = { nueva: "Nueva", asignada: "Asignada", en_proceso: "En proceso", resuelta: "Resuelta", cerrada: "Cerrada" };
const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };
const FILTROS: { clave: string; etiqueta: string }[] = [
  { clave: "abiertas", etiqueta: "Abiertas" },
  { clave: "resueltas", etiqueta: "Resueltas" },
  { clave: "cerradas", etiqueta: "Cerradas" },
  { clave: "todas", etiqueta: "Todas" },
];

const POR_PAGINA = 20;

/** En escritorio el contenido va a la vista; en celular, plegado bajo su título para que cada incidencia ocupe poco. */
function Plegable({ titulo, abierto, children }: { titulo: string; abierto?: boolean; children: React.ReactNode }) {
  return (
    <>
      <div className="hidden md:block">{children}</div>
      <details open={abierto} className="md:hidden">
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-extrabold">
          <span>{titulo}</span>
        </summary>
        {children}
      </details>
    </>
  );
}

const dias = (desde: string, hasta: number) => Math.max(0, Math.floor((hasta - Date.parse(desde)) / 86400000));
const edad = (n: number) => (n === 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

export default async function Incidencias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ver?: string; pagina?: string; inc?: string }> }) {
  const sp = await searchParams;
  const { ok, error } = sp;
  const ver = FILTROS.some((f) => f.clave === sp.ver) ? (sp.ver as string) : "abiertas";
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);
  // Incidencia sobre la que se acaba de actuar: su tarjeta muestra el aviso y se abre.
  const inc = sp.inc && /^[0-9a-f-]{36}$/i.test(sp.inc) ? sp.inc : "";
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const ahora = ahoraMs();
  const conMultas = moduloActivo(condominio.modulos, "cobranza");
  const conOrdenes = moduloActivo(condominio.modulos, "mantenimiento");
  const venceSugerido = new Date(Date.parse(`${hoyISO()}T12:00:00Z`) + 15 * 86400000).toISOString().slice(0, 10);
  const ESTADO_ORDEN: Record<string, string> = { abierta: "abierta", en_proceso: "en proceso", hecha: "hecha", cancelada: "cancelada" };

  const cuenta = () => supabase.from("incidencias").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId);
  let consulta = supabase.from("incidencias").select("*", { count: "exact" }).eq("condominio_id", condominioId);
  if (ver === "resueltas") consulta = consulta.eq("estado", "resuelta");
  else if (ver === "cerradas") consulta = consulta.eq("estado", "cerrada");
  else if (ver === "abiertas") consulta = consulta.not("estado", "in", "(resuelta,cerrada)");
  const [{ data: deLaPagina, count }, { data: provs }, { count: nAbiertas }, { count: nNuevas }, { count: nSinAtender }, { count: nAtencion }] = await Promise.all([
    consulta
      .order("creado_en", { ascending: false })
      .order("id")
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    supabase.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "proveedor").eq("estado", "activo"),
    cuenta().not("estado", "in", "(resuelta,cerrada)"),
    cuenta().eq("estado", "nueva"),
    cuenta().eq("estado", "nueva").lte("creado_en", new Date(ahora - 3 * 86400000).toISOString()),
    cuenta().in("estado", ["en_proceso", "asignada"]),
  ]);
  const visibles = deLaPagina ?? [];
  // Si la incidencia recién atendida no cae en esta página (cambió de estado o está más atrás), se muestra al principio.
  if (inc && !visibles.some((i) => i.id === inc)) {
    const { data: reciente } = await supabase.from("incidencias").select("*").eq("condominio_id", condominioId).eq("id", inc).maybeSingle();
    if (reciente) visibles.unshift(reciente);
  }
  const avisoEnTarjeta = !!inc && visibles.some((i) => i.id === inc);
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (n: number) => `/admin/incidencias?ver=${ver}${n > 1 ? `&pagina=${n}` : ""}`;

  const ids = visibles.map((i) => i.id);
  const [{ data: comentarios }, { data: unidadesRep }] = await Promise.all([
    ids.length ? supabase.from("incidencia_comentarios").select("id, incidencia_id, user_id, cuerpo, interno, creado_en").in("incidencia_id", ids).order("creado_en") : Promise.resolve({ data: [] as { id: string; incidencia_id: string; user_id: string; cuerpo: string; interno: boolean; creado_en: string }[] }),
    supabase.from("inscripciones").select("user_id, unidad").eq("condominio_id", condominioId).not("unidad", "is", null),
  ]);
  const { data: avisosData } = ids.length ? await supabase.rpc("avisos_incidencia", { p_incidencias: ids }) : { data: [] };
  type AvisoResp = { comentario_id: string; destinatario: string; notificada: boolean; leida_en: string | null; correo_estado: string; correo_enviado_en: string | null };
  const avisosPor = new Map<string, AvisoResp[]>();
  for (const a of (avisosData ?? []) as AvisoResp[]) avisosPor.set(a.comentario_id, [...(avisosPor.get(a.comentario_id) ?? []), a]);
  const personas = [...new Set([...(provs?.map((p) => p.user_id) ?? []), ...visibles.flatMap((i) => [i.proveedor_id, i.reportada_por]), ...(comentarios ?? []).map((c) => c.user_id)].filter(Boolean))] as string[];
  const { data: perfiles } = personas.length ? await supabase.from("perfiles").select("id, nombre").in("id", personas) : { data: [] as { id: string; nombre: string }[] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id, p.nombre]));
  const unidadDe = new Map((unidadesRep ?? []).map((u) => [u.user_id, u.unidad as string]));
  const proveedores = [...new Set(provs?.map((p) => p.user_id))];
  const fotos = await urlsFirmadas(supabase, visibles.flatMap((i) => [i.foto_url, i.evidencia_foto, ...(i.evidencia_fotos ?? [])]));
  // Resolución de cada incidencia: multa (cuota ligada) u orden de trabajo.
  const [{ data: multasData }, { data: ordenesData }] = await Promise.all([
    ids.length && conMultas ? supabase.from("cuotas").select("id, incidencia_id, unidad, monto, estado, vence").eq("condominio_id", condominioId).in("incidencia_id", ids) : Promise.resolve({ data: null }),
    ids.length && conOrdenes ? supabase.from("ordenes_trabajo").select("id, incidencia_id, titulo, estado, fecha_programada").eq("condominio_id", condominioId).in("incidencia_id", ids) : Promise.resolve({ data: null }),
  ]);
  const multas = (multasData ?? []) as { id: string; incidencia_id: string; unidad: string; monto: number; estado: string; vence: string }[];
  const ordenes = (ordenesData ?? []) as { id: string; incidencia_id: string; titulo: string; estado: string; fecha_programada: string | null }[];
  const porIncidencia = new Map<string, NonNullable<typeof comentarios>>();
  for (const c of comentarios ?? []) porIncidencia.set(c.incidencia_id, [...(porIncidencia.get(c.incidencia_id) ?? []), c]);

  return (
    <>
      <Titulo>Incidencias · Mesa de ayuda</Titulo>
      {!avisoEnTarjeta && <Aviso ok={ok} error={error} />}

      <div className="mb-6 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { n: nAbiertas ?? 0, t: "abiertas" },
          { n: nNuevas ?? 0, t: "nuevas" },
          { n: nSinAtender ?? 0, t: "nuevas con 3 días o más" },
          { n: nAtencion ?? 0, t: "en atención" },
        ].map((c) => (
          <div key={c.t} className="border-2 border-navy bg-surface p-3">
            <p className="text-2xl font-extrabold">{c.n}</p>
            <p className="text-xs">{c.t}</p>
          </div>
        ))}
      </div>

      <details className="mb-6 max-w-4xl border-2 border-navy bg-surface p-4">
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">
          <span>Levantar una incidencia</span>
        </summary>
        <form action={crearIncidenciaAdmin} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Categoría
            <select name="categoria" className={campo}>
              {["Mantenimiento", "Seguridad", "Limpieza", "Ruido", "Áreas comunes", "Otro"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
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
            Ubicación
            <input name="ubicacion" maxLength={120} placeholder="Área común, andador, caseta…" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Unidad relacionada (opcional)
            <input name="unidad" maxLength={20} className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Descripción
            <textarea name="descripcion" rows={3} maxLength={2000} className={`${campo} py-2`} />
          </label>
          <div className="sm:col-span-2">
            <FotoInput name="foto" condominioId={condominioId} carpeta="incidencias" etiqueta="Foto (opcional)" />
          </div>
          <div className="sm:col-span-2">
            <BotonEnvio className={botonPrimario} pendiente="Creando…">
              Crear incidencia
            </BotonEnvio>
          </div>
        </form>
      </details>

      <nav aria-label="Filtro" className="mb-4 grid max-w-4xl grid-cols-2 gap-2 sm:flex">
        {FILTROS.map((f) => (
          <Link key={f.clave} href={`/admin/incidencias?ver=${f.clave}`} aria-current={ver === f.clave ? "page" : undefined} className={`flex min-h-11 items-center justify-center border-2 border-navy px-3 text-sm font-extrabold ${ver === f.clave ? "bg-green text-tinta-fija" : "bg-surface"}`}>
            {f.etiqueta}
          </Link>
        ))}
      </nav>

      {!visibles.length && <p className="text-mute">No hay incidencias en esta vista.</p>}
      <div className="max-w-4xl">
        {total > 0 && (
          <p className="mb-3 text-sm font-semibold" role="status">
            Mostrando {Math.min((pagina - 1) * POR_PAGINA + 1, total)}–{Math.min(pagina * POR_PAGINA, total)} de {total}
          </p>
        )}
        <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de incidencias (arriba)" className="mb-4" />
      </div>
      <Renglones className={visibles.length ? "max-w-4xl" : "hidden"}>
        {visibles.map((i) => {
          const hilo = porIncidencia.get(i.id) ?? [];
          const cerrada = i.estado === "resuelta" || i.estado === "cerrada";
          const reportante = i.origen === "administracion" ? "Administración" : (nombres.get(i.reportada_por) ?? (i.origen === "vigilancia" ? "Vigilancia" : "Residente"));
          const unidadRep = i.unidad ?? (i.origen === "residente" ? unidadDe.get(i.reportada_por) : null);
          return (
            <Renglon
              key={i.id}
              id={`inc-${i.id}`}
              abierto={inc === i.id}
              titulo={i.categoria}
              detalle={[`#${i.numero}`, i.ubicacion, unidadRep ? `unidad ${unidadRep}` : reportante, cerrada ? null : edad(dias(i.creado_en, ahora))].filter(Boolean).join(" · ")}
              estado={
                <>
                  {!cerrada && i.prioridad === "alta" && <Etiqueta tono="rojo">Alta</Etiqueta>}
                  <Etiqueta tono={cerrada ? "verde" : "azul"}>{ETIQUETA[i.estado]}</Etiqueta>
                </>
              }
            >
              {inc === i.id && <Aviso ok={ok} error={error} />}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-sm text-mute">
                  Reportó {reportante}
                  {unidadRep ? `, unidad ${unidadRep}` : ""} el {fechaCorta(i.creado_en)}
                  {cerrada && i.resuelta_en ? ` · resuelta en ${dias(i.creado_en, Date.parse(i.resuelta_en))} días` : ""}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {i.origen === "administracion" && <Etiqueta tono="azul">Creada por administración</Etiqueta>}
                  {i.origen === "vigilancia" && <Etiqueta tono="azul">Reportada por vigilancia</Etiqueta>}
                  <Etiqueta tono={PRIORIDAD[i.prioridad]}>{`Prioridad ${i.prioridad}`}</Etiqueta>
                </div>
              </div>

              {i.descripcion && <p className="mt-2 whitespace-pre-line">{i.descripcion}</p>}
              <Miniatura url={fotos.get(i.foto_url ?? "")} alt="Foto del reporte" />
              {i.evidencia && (
                <p className="mt-2 text-sm">
                  <strong>Evidencia del proveedor:</strong> {i.evidencia}
                </p>
              )}
              {(i.evidencia_fotos?.length ? i.evidencia_fotos : i.evidencia_foto ? [i.evidencia_foto] : []).map((r: string, n: number) => <Miniatura key={r} url={fotos.get(r)} alt={`Foto de evidencia del proveedor ${n + 1}`} />)}

              <div className="mt-3 border-t border-line pt-1 md:pt-3">
              <Plegable titulo="Estado, prioridad y proveedor" abierto={inc === i.id}>
              <div className="flex flex-wrap items-end gap-3">
                <form action={cambiarEstadoIncidencia.bind(null, i.id)} className="flex items-end gap-2">
                  <label className="block text-xs font-semibold">
                    Estado
                    {/* Con key, al guardar la lista muestra el valor nuevo; sin ella React la regresa al anterior. */}
                    <select key={i.estado} name="estado" defaultValue={i.estado} className="mt-1 block min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                      {ESTADOS.map((e) => (
                        <option key={e} value={e}>
                          {ETIQUETA[e]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <BotonEnvio className={botonSecundario}>Guardar estado</BotonEnvio>
                </form>
                <form action={cambiarPrioridadIncidencia.bind(null, i.id)} className="flex items-end gap-2">
                  <label className="block text-xs font-semibold">
                    Prioridad
                    <select key={i.prioridad} name="prioridad" defaultValue={i.prioridad} className="mt-1 block min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                      <option value="baja">Baja</option>
                      <option value="media">Media</option>
                      <option value="alta">Alta</option>
                    </select>
                  </label>
                  <BotonEnvio className={botonSecundario}>Guardar prioridad</BotonEnvio>
                </form>
                <div className="text-sm">
                  {i.proveedor_id && <p className="font-semibold">Proveedor: {nombres.get(i.proveedor_id) ?? "Asignado"}</p>}
                  {(i.estado === "nueva" || i.estado === "asignada") && proveedores.length > 0 && (
                    <form action={asignarProveedor.bind(null, i.id)} className="flex gap-2">
                      <select name="proveedor" aria-label="Proveedor" className="min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                        {proveedores.map((p) => (
                          <option key={p} value={p}>
                            {nombres.get(p) ?? "Proveedor"}
                          </option>
                        ))}
                      </select>
                      <BotonEnvio className={botonSecundario} pendiente="Asignando…">Asignar</BotonEnvio>
                    </form>
                  )}
                </div>
              </div>
              </Plegable>
              </div>

              {(conMultas || conOrdenes) &&
                (() => {
                  const susMultas = multas.filter((m) => m.incidencia_id === i.id);
                  const susOrdenes = ordenes.filter((o) => o.incidencia_id === i.id);
                  const sinDecidir = !susMultas.length && !susOrdenes.length;
                  if (sinDecidir && cerrada) return null;
                  return (
                    <section aria-label="Resolución" className="mt-3 border-t border-line pt-3">
                      <p className="mb-2 text-sm font-extrabold">Resolución</p>
                      {sinDecidir && (
                        <p className="mb-2 rounded-lg bg-amber-soft p-2 text-sm font-semibold text-amber">
                          Falta decidir cómo procede: {[conMultas && "multa", conOrdenes && "orden de trabajo"].filter(Boolean).join(" u ")}.
                        </p>
                      )}
                      <ul className="mb-2 space-y-1 text-sm">
                        {susMultas.map((m) => (
                          <li key={m.id}>
                            <strong>Multa:</strong> {mxn(Number(m.monto))} a la unidad {m.unidad} · {m.estado === "pagada" ? "pagada" : m.estado === "cancelada" ? "cancelada" : `por pagar, vence el ${fechaCorta(`${m.vence}T12:00:00`)}`} ·{" "}
                            <Link href={`/admin/cobranza?unidad=${encodeURIComponent(m.unidad)}`} className="inline-flex min-h-11 items-center font-semibold underline">
                              Ver en Cobranza
                            </Link>
                          </li>
                        ))}
                        {susOrdenes.map((o) => (
                          <li key={o.id}>
                            <strong>Orden de trabajo:</strong> {o.titulo} · {ESTADO_ORDEN[o.estado] ?? o.estado}
                            {o.fecha_programada ? ` · programada el ${fechaCorta(`${o.fecha_programada}T12:00:00`)}` : ""} ·{" "}
                            <Link href="/admin/mantenimiento?vista=ordenes" className="inline-flex min-h-11 items-center font-semibold underline">
                              Ver en Mantenimiento
                            </Link>
                          </li>
                        ))}
                      </ul>
                      {!cerrada && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {conMultas && (
                            <details className="border-2 border-navy bg-bg p-3">
                              <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">
                                <span>Aplicar multa</span>
                              </summary>
                              <form action={multarIncidencia.bind(null, i.id)} className="mt-2 grid gap-2">
                                <label className="block text-sm font-semibold">
                                  Unidad a la que se multa
                                  <input name="unidad" required maxLength={20} defaultValue={unidadRep && i.origen !== "residente" ? unidadRep : ""} className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Monto (MXN)
                                  <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Fecha límite de pago
                                  <input name="vence" type="date" required defaultValue={venceSugerido} className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Motivo de la multa
                                  <textarea name="motivo" required minLength={10} maxLength={1000} rows={5} placeholder="Describe qué pasó, cuándo y qué artículo del reglamento se incumplió." className={`${campo} py-2`} />
                                  <span className="mt-1 block text-xs font-normal text-mute">Este texto le llega a la unidad multada: aviso en la app y correo con la notificación en PDF; la administración recibe copia del correo. La primera línea aparece en su estado de cuenta.</span>
                                </label>
                                <BotonConfirmar className={botonSecundario} mensaje="¿Cargar esta multa a la unidad? Se crea la cuota y se le avisa por la app y por correo con la notificación en PDF.">
                                  Cargar multa a la unidad
                                </BotonConfirmar>
                              </form>
                            </details>
                          )}
                          {conOrdenes && (
                            <details className="border-2 border-navy bg-bg p-3">
                              <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">
                                <span>Generar orden de trabajo</span>
                              </summary>
                              <form action={ordenDesdeIncidencia.bind(null, i.id)} className="mt-2 grid gap-2">
                                <label className="block text-sm font-semibold">
                                  Qué hay que hacer
                                  <input name="titulo" required minLength={3} maxLength={160} defaultValue={[i.categoria, i.ubicacion].filter(Boolean).join(" · ")} className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Fecha programada (opcional)
                                  <input name="fecha_programada" type="date" className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Proveedor (opcional)
                                  <input name="proveedor" maxLength={120} className={campo} />
                                </label>
                                <label className="block text-sm font-semibold">
                                  Costo estimado (opcional)
                                  <input name="costo_estimado" type="number" inputMode="decimal" min={0} step="0.01" className={campo} />
                                </label>
                                <BotonEnvio className={botonSecundario} pendiente="Creando orden…">
                                  Crear orden de trabajo
                                </BotonEnvio>
                              </form>
                            </details>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })()}

              <div className="mt-3 border-t border-line pt-1 md:pt-3">
              <Plegable titulo={`Seguimiento (${hilo.length})`} abierto={inc === i.id}>
                <p className="mb-2 hidden text-sm font-extrabold md:block">Seguimiento ({hilo.length})</p>
                {hilo.length > 0 && (
                  <ul className="mb-3 space-y-2">
                    {hilo.map((c) => (
                      <li key={c.id} className={`rounded-lg p-2 text-sm ${c.interno ? "border border-dashed border-navy bg-amber-soft" : "bg-bg"}`}>
                        <p className="text-xs font-semibold text-mute">
                          {nombres.get(c.user_id) ?? "Usuario"} · {fechaHora(c.creado_en)}
                          {c.interno ? " · NOTA INTERNA (no la ve el residente)" : ""}
                        </p>
                        <p className="whitespace-pre-line">{c.cuerpo}</p>
                        {(avisosPor.get(c.id) ?? []).map((a, n) => (
                          <p key={n} className="mt-1 text-xs">
                            <strong>Para {a.destinatario}:</strong> app {a.notificada ? (a.leida_en ? `✓ leída el ${fechaHora(a.leida_en)}` : "✓ enviada, sin leer") : "sin notificar"} · correo{" "}
                            {a.correo_estado === "enviado" ? `✓ enviado el ${a.correo_enviado_en ? fechaHora(a.correo_enviado_en) : ""}` : a.correo_estado === "sin_correo" ? "no enviado (sin correo registrado)" : a.correo_estado === "fallido" ? "✗ falló" : "pendiente"}
                          </p>
                        ))}
                        {!c.interno && (avisosPor.get(c.id) ?? []).length > 0 && (
                          <form action={reenviarRespuesta.bind(null, c.id)} className="mt-1">
                            <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-3 text-xs font-extrabold" pendiente="Enviando…">
                              {(avisosPor.get(c.id) ?? []).some((a) => a.correo_estado === "enviado") ? "Reenviar por correo" : "Enviar por correo"}
                            </BotonEnvio>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <form action={comentarIncidencia.bind(null, i.id)} className="space-y-2">
                  <textarea name="cuerpo" rows={2} maxLength={2000} required aria-label="Comentario" placeholder="Responder a quien reportó o dejar una nota…" className={`${campo} py-2`} />
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" name="interno" className="size-5 accent-green" />
                      Nota interna (solo administración y comité)
                    </label>
                    <BotonEnvio className={botonSecundario} pendiente="Guardando…">
                      Enviar
                    </BotonEnvio>
                  </div>
                </form>
              </Plegable>
              </div>
            </Renglon>
          );
        })}
      </Renglones>
      <div className="max-w-4xl">
        <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de incidencias" className="mt-4" />
      </div>
    </>
  );
}
