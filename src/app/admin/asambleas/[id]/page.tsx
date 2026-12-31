import { Enlace as Link } from "@/app/enlace";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { videoActivo } from "@/lib/asamblea-video";
import { porcentaje, presentesDe } from "@/lib/asambleas";
import {
  abrirVideo, abrirVotacion, agregarPunto, cambiarEstadoAsamblea, cerrarVideo, cerrarVotacion, editarAsamblea, quitarAsistencia, quitarPunto, registrarAsistencia, registrarVotoPresencial, vincularActa,
} from "../../asambleas-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, Etiqueta, Titulo } from "../../ui";

export const metadata = { title: "Asamblea · Administración" };

/** Valor para datetime-local en hora de México. */
const fechaInput = (iso: string) => {
  const d = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  return d.replace(" ", "T");
};

const ESTADO: Record<string, [string, string]> = { programada: ["Programada", "ambar"], en_curso: ["En curso", "verde"], cerrada: ["Cerrada", "gris"], cancelada: ["Cancelada", "rojo"] };

export default async function Asamblea({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data: a } = await supabase.from("asambleas").select("*").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!a) notFound();

  const [{ data: puntos }, { data: asistencia }, { data: unidades }, { data: actas }] = await Promise.all([
    supabase.from("asamblea_puntos").select("*").eq("asamblea_id", id).order("orden"),
    supabase.from("asamblea_asistencia").select("*").eq("asamblea_id", id),
    supabase.from("unidades").select("numero, activa, propietario").eq("condominio_id", condominioId).eq("activa", true),
    supabase.from("documentos").select("id, titulo").eq("condominio_id", condominioId).eq("categoria", "acta").order("creado_en", { ascending: false }),
  ]);
  const { data: bloq } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const bloqueadas = new Map(((bloq ?? []) as { unidad: string; por_morosidad: boolean; por_fondo: boolean }[]).filter((b) => b.por_morosidad || b.por_fondo).map((b) => [b.unidad, b]));
  const ids = (puntos ?? []).map((p) => p.id);
  const { data: votos } = ids.length ? await supabase.from("asamblea_votos").select("punto_id, unidad, voto").in("punto_id", ids) : { data: [] };
  const conVideo = videoActivo(condominio.modulos);
  const presentes = presentesDe(asistencia, !!a.video);
  // Con videoconferencia, quien confirmó y aún no entra no cuenta para el quórum: se lista aparte.
  const porEntrar = presentesDe(asistencia, false).filter((x) => !presentes.includes(x));
  const totalUnidades = (unidades ?? []).length;
  const quorum = porcentaje(presentes.length, totalUnidades);
  const hayQuorum = quorum >= Number(a.quorum_pct);
  const sinAsistir = (unidades ?? []).filter((u) => !presentes.some((p) => p.unidad === u.numero)).sort((x, y) => x.numero.localeCompare(y.numero, "es", { numeric: true }));
  const [etiqueta, tono] = ESTADO[a.estado] ?? [a.estado, "gris"];

  return (
    <>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Titulo>{a.titulo}</Titulo>
          <p className="-mt-4 mb-4 text-sm text-mute">
            {fechaHora(a.fecha)} · {a.tipo}
            {a.lugar ? ` · ${a.lugar}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta tono={tono}>{etiqueta}</Etiqueta>
          {a.estado === "programada" && (
            <form action={cambiarEstadoAsamblea.bind(null, id, "en_curso")}>
              <BotonEnvio className={botonPrimario} pendiente="Iniciando…">
                Iniciar asamblea
              </BotonEnvio>
            </form>
          )}
          {a.estado === "en_curso" && (
            <form action={cambiarEstadoAsamblea.bind(null, id, "cerrada")}>
              <BotonConfirmar className="min-h-11 border-2 border-navy bg-surface px-4 font-extrabold" mensaje="¿Cerrar la asamblea? Se cierran las votaciones abiertas y ya no se recibirán confirmaciones.">
                Cerrar asamblea
              </BotonConfirmar>
            </form>
          )}
          {a.estado === "programada" && (
            <form action={cambiarEstadoAsamblea.bind(null, id, "cancelada")}>
              <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold text-red" mensaje="¿Cancelar la asamblea?">
                Cancelar
              </BotonConfirmar>
            </form>
          )}
          <Link href={`/admin/asambleas/${id}/acta`} className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 font-semibold">
            Resumen para imprimir
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />
      {a.descripcion && <p className="mb-4 max-w-3xl text-sm">{a.descripcion}</p>}

      {a.estado !== "cerrada" && a.estado !== "cancelada" && (
        <details className="mb-6 border-2 border-navy bg-surface p-4">
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">
            <span>Editar datos de la asamblea</span>
          </summary>
          <form action={editarAsamblea.bind(null, id)} className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="block text-sm font-semibold">
              Título
              <input name="titulo" required defaultValue={a.titulo} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Fecha y hora (hora de México)
              <input name="fecha" type="datetime-local" required defaultValue={fechaInput(a.fecha)} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Lugar
              <input name="lugar" defaultValue={a.lugar ?? ""} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Quórum requerido (%)
              <input name="quorum" type="number" inputMode="numeric" min={1} max={100} defaultValue={Number(a.quorum_pct)} className={campo} />
            </label>
            <label className="block text-sm font-semibold md:col-span-2">
              Descripción
              <textarea name="descripcion" rows={3} defaultValue={a.descripcion ?? ""} className={`${campo} py-2`} />
            </label>
            {conVideo && (
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold md:col-span-2">
                <input type="checkbox" name="video" defaultChecked={!!a.video} className="size-5 accent-green" />
                Con videoconferencia: las casas entran y votan desde Condomia
              </label>
            )}
            <div>
              <BotonEnvio className={botonPrimario} pendiente="Guardando…">
                Guardar cambios
              </BotonEnvio>
            </div>
          </form>
        </details>
      )}

      {conVideo && a.video && (a.estado === "programada" || a.estado === "en_curso") && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border-2 border-navy bg-surface p-4">
          <div>
            <h2 className="text-lg">Videoconferencia</h2>
            <p className="text-sm text-mute">
              {a.video_abierta_en ? "Está abierta: las casas ya pueden entrar desde su Asamblea." : "Está cerrada. Al abrirla, las casas ven el botón para entrar. No manda avisos."} Dura hasta 8 horas y no se graba.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {a.video_abierta_en ? (
              <>
                <Link href={`/admin/asambleas/${id}/sala`} className={botonPrimario}>
                  Entrar a la videoconferencia
                </Link>
                <form action={cerrarVideo.bind(null, id)}>
                  <BotonConfirmar className={botonSecundario} mensaje="¿Terminar la videoconferencia? Salen todas las personas conectadas. La Asamblea sigue abierta.">
                    Terminar videoconferencia
                  </BotonConfirmar>
                </form>
              </>
            ) : (
              <form action={abrirVideo.bind(null, id)}>
                <BotonEnvio className={botonPrimario} pendiente="Abriendo…">
                  Abrir videoconferencia
                </BotonEnvio>
              </form>
            )}
          </div>
        </section>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold text-mute">Unidades presentes</p>
          <p className="text-3xl font-extrabold">
            {presentes.length} <span className="text-base font-semibold text-mute">de {totalUnidades}</span>
          </p>
        </div>
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold text-mute">Quórum alcanzado</p>
          <p className="text-3xl font-extrabold">{quorum} %</p>
        </div>
        <div className="col-span-2 border-2 border-navy bg-surface p-4 sm:col-span-1">
          <p className="text-sm font-semibold text-mute">Requerido: {Number(a.quorum_pct)} %</p>
          <p className="mt-1">
            <Etiqueta tono={hayQuorum ? "verde" : "ambar"}>{hayQuorum ? "Hay quórum" : "Falta quórum"}</Etiqueta>
          </p>
        </div>
      </div>

      <section className="mb-8 border-2 border-navy bg-surface p-5">
        <h2 className="mb-3 text-xl">Orden del día y votaciones</h2>
        <ol className="space-y-4">
          {(puntos ?? []).map((p) => {
            const v = (votos ?? []).filter((x) => x.punto_id === p.id);
            const n = (t: string) => v.filter((x) => x.voto === t).length;
            return (
              <li key={p.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">
                      {p.orden}. {p.titulo}
                    </p>
                    {p.descripcion && <p className="text-sm text-mute">{p.descripcion}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {p.votacion && (
                      <Etiqueta tono={p.cerrado ? "gris" : p.abierta ? "verde" : "ambar"}>
                        {p.cerrado ? `Cerrada · ${p.resultado}` : p.abierta ? "Votación abierta" : "Votación por abrir"}
                      </Etiqueta>
                    )}
                    {p.votacion && !p.abierta && !p.cerrado && a.estado !== "cerrada" && (
                      <form action={abrirVotacion.bind(null, id, p.id)}>
                        <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-3 font-extrabold text-tinta-fija" pendiente="…">
                          Abrir votación
                        </BotonEnvio>
                      </form>
                    )}
                    {p.votacion && p.abierta && !p.cerrado && (
                      <form action={cerrarVotacion.bind(null, id, p.id)}>
                        <BotonConfirmar className="min-h-11 rounded-lg border border-navy px-3 font-extrabold" mensaje="¿Cerrar la votación de este punto? El resultado se publica a los residentes.">
                          Cerrar votación
                        </BotonConfirmar>
                      </form>
                    )}
                    {a.estado !== "cerrada" && (
                      <form action={quitarPunto.bind(null, id, p.id)}>
                        <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold text-red" mensaje="¿Quitar este punto?">
                          Quitar
                        </BotonConfirmar>
                      </form>
                    )}
                  </div>
                </div>
                {p.votacion && (
                  <div className="mt-3 space-y-2 text-sm">
                    <p>
                      <strong>A favor:</strong> {n("favor")} · <strong>En contra:</strong> {n("contra")} · <strong>Abstención:</strong> {n("abstencion")} · votaron {v.length} de {presentes.length} presentes
                    </p>
                    {!p.cerrado && presentes.length > 0 && (
                      <form action={registrarVotoPresencial.bind(null, id, p.id)} className="flex flex-wrap items-center gap-2">
                        <select name="unidad" required defaultValue="" aria-label="Unidad" className="min-h-11 rounded-lg border border-line bg-bg px-2">
                          <option value="" disabled>
                            Registrar voto de la unidad…
                          </option>
                          {presentes.map((x) => (
                            <option key={x.unidad} value={x.unidad}>
                              {x.unidad}
                            </option>
                          ))}
                        </select>
                        <select name="voto" required defaultValue="" aria-label="Voto" className="min-h-11 rounded-lg border border-line bg-bg px-2">
                          <option value="" disabled>
                            Voto
                          </option>
                          <option value="favor">A favor</option>
                          <option value="contra">En contra</option>
                          <option value="abstencion">Abstención</option>
                        </select>
                        <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 font-semibold" pendiente="…">
                          Registrar
                        </BotonEnvio>
                      </form>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {(puntos ?? []).length === 0 && <p className="text-mute">Aún no hay puntos. Agrega el orden del día.</p>}
        {a.estado !== "cerrada" && (
          <form action={agregarPunto.bind(null, id)} className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-[2fr_2fr_auto_auto] md:items-end">
            <label className="block text-sm font-semibold">
              Punto
              <input name="titulo" required placeholder="Aprobación del presupuesto 2027" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Detalle (opcional)
              <input name="descripcion" className={campo} />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="votacion" className="size-5 accent-green" />
              Se vota
            </label>
            <BotonEnvio className={botonPrimario} pendiente="…">
              Agregar
            </BotonEnvio>
          </form>
        )}
      </section>

      <section className="mb-8 border-2 border-navy bg-surface p-5">
        <h2 className="mb-1 text-xl">Asistencia</h2>
        <p className="mb-3 text-sm text-mute">Los residentes confirman la asistencia de su unidad desde la app; aquí registras a quien llega en persona. Cada unidad cuenta un voto.</p>
        {a.estado !== "cerrada" && a.estado !== "cancelada" && (
          <form action={registrarAsistencia.bind(null, id)} className="mb-4 flex flex-wrap items-end gap-3">
            <label className="block text-sm font-semibold">
              Unidad
              <select name="unidad" required defaultValue="" className={campo}>
                <option value="" disabled>
                  Elige…
                </option>
                {sinAsistir.map((u) => (
                  <option key={u.numero} value={u.numero}>
                    {u.numero}
                    {u.propietario ? ` · ${u.propietario}` : ""}
                    {bloqueadas.has(u.numero) ? " · BLOQUEADA" : " · sin bloqueo"}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Quién asiste (opcional)
              <input name="asistente" className={campo} />
            </label>
            <BotonEnvio className={botonPrimario} pendiente="…">
              Registrar asistencia
            </BotonEnvio>
          </form>
        )}
        <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {presentes.map((x) => (
            <li key={x.unidad} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-1 text-sm">
              <span>
                <strong>{x.unidad}</strong> {x.asistente ? `· ${x.asistente}` : ""} <span className="text-xs text-mute">{x.presencial ? "(en persona)" : a.video ? "(videoconferencia)" : "(app)"}</span>{" "}
                <Etiqueta tono={bloqueadas.has(x.unidad) ? "rojo" : "verde"}>{bloqueadas.has(x.unidad) ? "Bloqueada" : "Sin bloqueo"}</Etiqueta>
              </span>
              {a.estado !== "cerrada" && (
                <form action={quitarAsistencia.bind(null, id, x.unidad)}>
                  <BotonConfirmar className="min-h-11 min-w-11 px-2 text-sm underline" etiqueta={`Quitar asistencia de la unidad ${x.unidad}`} mensaje={`¿Quitar la asistencia de la unidad ${x.unidad}? Deja de contar para el quórum.`}>
                    Quitar
                  </BotonConfirmar>
                </form>
              )}
            </li>
          ))}
          {presentes.length === 0 && <li className="text-mute">Aún no hay asistentes.</li>}
        </ul>
        {a.video && porEntrar.length > 0 && (
          <p className="mt-3 text-sm text-mute">Confirmaron y todavía no entran, así que no cuentan para el quórum: {porEntrar.map((x) => x.unidad).join(", ")}.</p>
        )}
      </section>

      <section className="border-2 border-navy bg-surface p-5">
        <h2 className="mb-3 text-xl">Acta</h2>
        <form action={vincularActa.bind(null, id)} className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
          <label className="block text-sm font-semibold">
            Documento del acta
            <select key={a.acta_documento ?? ""} name="documento" defaultValue={a.acta_documento ?? ""} className={campo}>
              <option value="" disabled>
                Elige un documento de tipo «Acta»…
              </option>
              {(actas ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.titulo}
                </option>
              ))}
            </select>
          </label>
          <BotonEnvio className="min-h-11 rounded-lg border border-line px-4 font-semibold" pendiente="…">
            Vincular
          </BotonEnvio>
          <Link href="/admin/documentos" className="inline-flex min-h-11 items-center text-sm underline">
            Subir el acta en Documentos
          </Link>
        </form>
      </section>
    </>
  );
}
