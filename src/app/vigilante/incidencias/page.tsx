import { contextoRol } from "@/lib/contexto";
import { fechaHora, haceDias } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { FotoInput } from "@/app/foto-input";
import { reportarIncidenciaVigilante } from "../acciones";

export const metadata = { title: "Incidencias · Vigilancia" };

const CATEGORIAS = ["Seguridad", "Daño en áreas comunes", "Falla de equipo (pluma, portón, cámara)", "Luz, agua o gas", "Ruido o conducta", "Vehículo o estacionamiento", "Otro"];
const ESTADO: Record<string, string> = { nueva: "Nueva", asignada: "Asignada", en_proceso: "En proceso", resuelta: "Resuelta", cerrada: "Cerrada" };
const TONO: Record<string, string> = { nueva: "ambar", asignada: "azul", en_proceso: "azul", resuelta: "verde", cerrada: "verde" };

/** La caseta reporta incidencias a la administración y ve el avance de las que ha reportado. */
export default async function IncidenciasVigilante({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoRol(["vigilante"]);
  const { data: mias } = await supabase
    .from("incidencias")
    .select("id, numero, categoria, ubicacion, descripcion, prioridad, estado, creado_en")
    .eq("condominio_id", condominioId)
    .eq("reportada_por", user.id)
    .gte("creado_en", haceDias(30))
    .order("creado_en", { ascending: false })
    .limit(20);

  return (
    <>
      <h1 className="text-2xl">Incidencias</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Incidencia enviada a la administración.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo enviar la incidencia. Escribe qué pasó y vuelve a enviarla; si sigue fallando, revisa la señal del teléfono.</p>}

      {/* data-no-swipe: deslizar sobre el formulario no cambia de pestaña (se perdería lo escrito y la foto). */}
      <form data-no-swipe action={reportarIncidenciaVigilante} className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <p className="font-extrabold">Reportar a la administración</p>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="categoria" required className={campo}>
            {CATEGORIAS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Lugar
          <input name="ubicacion" maxLength={120} placeholder="Acceso principal, casa 12, estacionamiento…" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          ¿Qué pasó?
          <textarea name="descripcion" required maxLength={2000} rows={4} className={`${campo} py-2`} />
        </label>
        <label className="block text-sm font-semibold">
          Urgencia
          <select name="prioridad" defaultValue="media" className={campo}>
            <option value="baja">Baja</option>
            <option value="media">Media</option>
            <option value="alta">Alta</option>
          </select>
        </label>
        <FotoInput name="foto" condominioId={condominioId} carpeta="incidencias" etiqueta="Foto (opcional)" />
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar incidencia</BotonEnvio>
        <p className="text-xs text-mute">Para una emergencia usa el botón SOS de Inicio.</p>
      </form>

      <h2 className="text-lg">Mis reportes (últimos 30 días)</h2>
      {mias?.length ? (
        <ul className="space-y-2">
          {mias.map((i) => (
            <li key={i.id} className="space-y-1 break-words rounded-xl border border-line bg-surface p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <strong>
                  #{i.numero} · {i.categoria}
                </strong>
                <Etiqueta tono={TONO[i.estado]}>{ESTADO[i.estado] ?? i.estado}</Etiqueta>
              </div>
              <p className="text-xs text-mute">
                {fechaHora(i.creado_en)}
                {i.ubicacion ? ` · ${i.ubicacion}` : ""}
              </p>
              {i.descripcion && <p className="break-words">{i.descripcion}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-mute">No has reportado incidencias en los últimos 30 días.</p>
      )}
    </>
  );
}
