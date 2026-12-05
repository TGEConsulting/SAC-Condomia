import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaCorta, fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { FotoInput } from "@/app/foto-input";
import { BotonEnvio } from "../componentes";
import { asignarProveedor } from "../acciones";
import { cambiarEstadoIncidencia, cambiarPrioridadIncidencia, comentarIncidencia, crearIncidenciaAdmin, reenviarRespuesta } from "../incidencias-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, Etiqueta, Titulo } from "../ui";

const ESTADOS = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const ETIQUETA: Record<string, string> = { nueva: "Nueva", asignada: "Asignada", en_proceso: "En proceso", resuelta: "Resuelta", cerrada: "Cerrada" };
const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };
const FILTROS: { clave: string; etiqueta: string }[] = [
  { clave: "abiertas", etiqueta: "Abiertas" },
  { clave: "resueltas", etiqueta: "Resueltas" },
  { clave: "cerradas", etiqueta: "Cerradas" },
  { clave: "todas", etiqueta: "Todas" },
];

const dias = (desde: string, hasta: number) => Math.max(0, Math.floor((hasta - Date.parse(desde)) / 86400000));
const edad = (n: number) => (n === 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

export default async function Incidencias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ver?: string }> }) {
  const { ok, error, ver = "abiertas" } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const ahora = ahoraMs();

  const [{ data: todas }, { data: provs }] = await Promise.all([
    supabase.from("incidencias").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(300),
    supabase.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "proveedor").eq("estado", "activo"),
  ]);
  const lista = todas ?? [];
  const abiertas = lista.filter((i) => i.estado !== "resuelta" && i.estado !== "cerrada");
  const sinAtender = abiertas.filter((i) => i.estado === "nueva" && dias(i.creado_en, ahora) >= 3).length;
  const visibles = lista.filter((i) => (ver === "todas" ? true : ver === "resueltas" ? i.estado === "resuelta" : ver === "cerradas" ? i.estado === "cerrada" : i.estado !== "resuelta" && i.estado !== "cerrada"));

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
  const porIncidencia = new Map<string, NonNullable<typeof comentarios>>();
  for (const c of comentarios ?? []) porIncidencia.set(c.incidencia_id, [...(porIncidencia.get(c.incidencia_id) ?? []), c]);

  return (
    <>
      <Titulo>Incidencias · Mesa de ayuda</Titulo>
      <Aviso ok={ok} error={error} />

      <div className="mb-6 grid max-w-4xl gap-3 sm:grid-cols-4">
        {[
          { n: abiertas.length, t: "abiertas" },
          { n: lista.filter((i) => i.estado === "nueva").length, t: "nuevas" },
          { n: sinAtender, t: "nuevas con 3 días o más" },
          { n: lista.filter((i) => i.estado === "en_proceso" || i.estado === "asignada").length, t: "en atención" },
        ].map((c) => (
          <div key={c.t} className="border-2 border-navy bg-surface p-3">
            <p className="text-2xl font-extrabold">{c.n}</p>
            <p className="text-xs">{c.t}</p>
          </div>
        ))}
      </div>

      <details className="mb-6 max-w-4xl border-2 border-navy bg-surface p-4">
        <summary className="cursor-pointer py-2.5 font-extrabold">+ Levantar una incidencia</summary>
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

      <nav aria-label="Filtro" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <Link key={f.clave} href={`/admin/incidencias?ver=${f.clave}`} aria-current={ver === f.clave ? "page" : undefined} className={`min-h-11 border-2 border-navy px-3 py-2.5 text-sm font-extrabold ${ver === f.clave ? "bg-green text-[#132c4b]" : "bg-surface"}`}>
            {f.etiqueta}
          </Link>
        ))}
      </nav>

      {!visibles.length && <p className="text-mute">No hay incidencias en esta vista.</p>}
      <div className="grid max-w-4xl gap-4">
        {visibles.map((i) => {
          const hilo = porIncidencia.get(i.id) ?? [];
          const cerrada = i.estado === "resuelta" || i.estado === "cerrada";
          const reportante = i.origen === "administracion" ? "Administración" : (nombres.get(i.reportada_por) ?? (i.origen === "vigilancia" ? "Vigilancia" : "Residente"));
          const unidadRep = i.unidad ?? (i.origen === "residente" ? unidadDe.get(i.reportada_por) : null);
          return (
            <article key={i.id} id={`inc-${i.id}`} className="scroll-mt-24 border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-mute">
                    #{i.numero} · {fechaCorta(i.creado_en)} ({cerrada && i.resuelta_en ? `resuelta en ${dias(i.creado_en, Date.parse(i.resuelta_en))} días` : edad(dias(i.creado_en, ahora))})
                  </p>
                  <h2 className="text-lg font-extrabold">{i.categoria}</h2>
                  <p className="text-sm text-mute">
                    {reportante}
                    {unidadRep ? ` · Unidad ${unidadRep}` : ""}
                    {i.ubicacion ? ` · ${i.ubicacion}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {i.origen === "administracion" && <Etiqueta tono="azul">Creada por administración</Etiqueta>}
                  {i.origen === "vigilancia" && <Etiqueta tono="azul">Reportada por vigilancia</Etiqueta>}
                  <Etiqueta tono={PRIORIDAD[i.prioridad]}>{i.prioridad}</Etiqueta>
                  <Etiqueta tono={cerrada ? "verde" : "azul"}>{ETIQUETA[i.estado]}</Etiqueta>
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

              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
                <form action={cambiarEstadoIncidencia.bind(null, i.id)} className="flex items-end gap-2">
                  <label className="block text-xs font-semibold">
                    Estado
                    <select name="estado" defaultValue={i.estado} className="mt-1 block min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                      {ESTADOS.map((e) => (
                        <option key={e} value={e}>
                          {ETIQUETA[e]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <BotonEnvio className={botonSecundario}>Guardar</BotonEnvio>
                </form>
                <form action={cambiarPrioridadIncidencia.bind(null, i.id)} className="flex items-end gap-2">
                  <label className="block text-xs font-semibold">
                    Prioridad
                    <select name="prioridad" defaultValue={i.prioridad} className="mt-1 block min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                      <option value="baja">Baja</option>
                      <option value="media">Media</option>
                      <option value="alta">Alta</option>
                    </select>
                  </label>
                  <BotonEnvio className={botonSecundario}>Guardar</BotonEnvio>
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

              <div className="mt-3 border-t border-line pt-3">
                <p className="mb-2 text-sm font-extrabold">Seguimiento ({hilo.length})</p>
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
                      <input type="checkbox" name="interno" className="size-5 accent-[#8cc56f]" />
                      Nota interna (solo administración y comité)
                    </label>
                    <BotonEnvio className={botonSecundario} pendiente="Guardando…">
                      Enviar
                    </BotonEnvio>
                  </div>
                </form>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
