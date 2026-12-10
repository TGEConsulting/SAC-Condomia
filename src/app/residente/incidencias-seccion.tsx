import type { SupabaseClient } from "@supabase/supabase-js";
import { fechaCorta, haceDias } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { FotoInput } from "@/app/foto-input";
import { Miniatura } from "@/app/miniatura";
import { urlsFirmadas } from "@/lib/fotos";
import { reportarIncidencia, responderIncidencia } from "./acciones";
import { Tarjeta } from "./tarjeta";

const FLUJO = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const ETIQUETA = ["Nueva", "Asignada", "En proceso", "Resuelta", "Cerrada"];

/** Reportar una incidencia y dar seguimiento a las propias (se muestra en la pestaña Comunidad). */
export async function IncidenciasSeccion({ supabase, user, condominioId, ok, error }: { supabase: SupabaseClient; user: { id: string }; condominioId: string; ok?: string; error?: string }) {
  const { data } = await supabase
    .from("incidencias")
    .select("*")
    .eq("reportada_por", user.id)
    // Las ya resueltas dejan de verse a los 7 días; se conservan para la administración según la retención.
    .or(`creado_en.gte.${haceDias(7)},estado.not.in.(resuelta,cerrada)`)
    .order("creado_en", { ascending: false })
    .limit(20);
  const fotos = await urlsFirmadas(supabase, (data ?? []).flatMap((i) => [i.foto_url, i.evidencia_foto, ...(i.evidencia_fotos ?? [])]));
  const idsInc = (data ?? []).map((i) => i.id);
  const { data: comentarios } = idsInc.length ? await supabase.from("incidencia_comentarios").select("id, incidencia_id, user_id, cuerpo, creado_en").in("incidencia_id", idsInc).order("creado_en") : { data: [] as { id: string; incidencia_id: string; user_id: string; cuerpo: string; creado_en: string }[] };

  return (
    <>
      <h2 id="incidencias" className="scroll-mt-[calc(6rem+env(safe-area-inset-top))] pt-2 text-2xl">
        Incidencias
      </h2>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      <Tarjeta titulo="Reportar una incidencia">
        <form action={reportarIncidencia} className="space-y-3">
          <label className="block text-sm font-semibold">
            Categoría
            <select name="categoria" className={campo}>
              {["Mantenimiento", "Seguridad", "Limpieza", "Ruido", "Áreas comunes", "Otro"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Ubicación (opcional)
            <input name="ubicacion" placeholder="Torre, piso, área…" maxLength={120} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Descripción (opcional)
            <textarea name="descripcion" rows={3} maxLength={2000} className={`${campo} py-2`} />
          </label>
          <label className="block text-sm font-semibold">
            Prioridad
            <select name="prioridad" defaultValue="media" className={campo}>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          <FotoInput name="foto" condominioId={condominioId} carpeta="incidencias" etiqueta="Foto (opcional)" camara={false} />
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar reporte</BotonEnvio>
        </form>
      </Tarjeta>

      {!data?.length && <p className="text-sm text-mute">Aún no has reportado incidencias.</p>}
      {data?.map((i) => {
        const paso = FLUJO.indexOf(i.estado);
        return (
          <Tarjeta key={i.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-extrabold">
                  {i.numero ? `#${i.numero} · ` : ""}
                  {i.categoria}
                </p>
                <p className="text-sm text-mute">
                  {fechaCorta(i.creado_en)}
                  {i.ubicacion ? ` · ${i.ubicacion}` : ""}
                </p>
              </div>
              <Etiqueta tono={paso >= 3 ? "verde" : "azul"}>{ETIQUETA[paso]}</Etiqueta>
            </div>
            <Miniatura url={fotos.get(i.foto_url ?? "")} alt="Tu foto del reporte" />
            {i.evidencia && <p className="mt-2 text-sm"><strong>Trabajo realizado:</strong> {i.evidencia}</p>}
            {(i.evidencia_fotos?.length ? i.evidencia_fotos : i.evidencia_foto ? [i.evidencia_foto] : []).map((r: string, n: number) => <Miniatura key={r} url={fotos.get(r)} alt={`Evidencia del trabajo ${n + 1}`} />)}
            <ol className="mt-3 grid grid-cols-5 gap-1" aria-label="Seguimiento">
              {ETIQUETA.map((e, n) => (
                // El paso actual no depende solo del color: va en negrita, subrayado y marcado para lectores de pantalla.
                <li key={e} aria-current={n === paso ? "step" : undefined} className={`text-center text-xs leading-tight ${n === paso ? "font-extrabold underline underline-offset-2" : n < paso ? "font-semibold" : "font-semibold text-mute"}`}>
                  <div className={`mb-1 h-2 ${n <= paso ? "bg-green" : "bg-track"}`} />
                  {e}
                  {n < paso && <span className="sr-only"> (completado)</span>}
                </li>
              ))}
            </ol>
            <div className="mt-3 space-y-2 border-t border-line pt-3">
              {(comentarios ?? []).filter((c) => c.incidencia_id === i.id).map((c) => (
                <p key={c.id} className={`rounded-lg p-2 text-sm ${c.user_id === user.id ? "bg-bg" : "bg-green-soft"}`}>
                  <span className="block text-xs font-semibold text-mute">
                    {c.user_id === user.id ? "Tú" : "Administración"} · {fechaCorta(c.creado_en)}
                  </span>
                  {c.cuerpo}
                </p>
              ))}
              <form action={responderIncidencia.bind(null, i.id)} className="flex gap-2">
                <input name="cuerpo" required maxLength={2000} aria-label="Escribe un mensaje" placeholder="Escribe un mensaje…" className={`${campo} mt-0 min-w-0 flex-1`} />
                <BotonEnvio className="min-h-11 shrink-0 rounded-lg border border-mute bg-surface px-3 text-sm font-extrabold" pendiente="…">Enviar</BotonEnvio>
              </form>
            </div>
          </Tarjeta>
        );
      })}
    </>
  );
}
