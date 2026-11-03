import { contextoRol } from "@/lib/contexto";
import { fechaCorta, haceDias } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { Miniatura } from "@/app/miniatura";
import { urlsFirmadas } from "@/lib/fotos";
import { reportarIncidencia } from "../acciones";
import { Tarjeta } from "../tarjeta";

const FLUJO = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const ETIQUETA = ["Nueva", "Asignada", "En proceso", "Resuelta", "Cerrada"];

export default async function Reportar() {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const { data } = await supabase
    .from("incidencias")
    .select("*")
    .eq("reportada_por", user.id)
    // Las ya resueltas dejan de verse a los 7 días; se conservan para la administración según la retención.
    .or(`creado_en.gte.${haceDias(7)},estado.not.in.(resuelta,cerrada)`)
    .order("creado_en", { ascending: false })
    .limit(20);
  const fotos = await urlsFirmadas(supabase, (data ?? []).flatMap((i) => [i.foto_url, i.evidencia_foto]));

  return (
    <>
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
            Ubicación
            <input name="ubicacion" placeholder="Torre, piso, área…" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Descripción
            <textarea name="descripcion" rows={3} className={`${campo} py-2`} />
          </label>
          <label className="block text-sm font-semibold">
            Prioridad
            <select name="prioridad" defaultValue="media" className={campo}>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          <FotoInput name="foto" condominioId={condominioId} carpeta="incidencias" etiqueta="Foto (opcional)" />
          <button className={`${botonPrimario} w-full`}>Enviar reporte</button>
        </form>
      </Tarjeta>

      {data?.map((i) => {
        const paso = FLUJO.indexOf(i.estado);
        return (
          <Tarjeta key={i.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">{i.categoria}</p>
                <p className="text-sm text-mute">
                  {fechaCorta(i.creado_en)}
                  {i.ubicacion ? ` · ${i.ubicacion}` : ""}
                </p>
              </div>
              <Etiqueta tono={paso >= 3 ? "verde" : "azul"}>{ETIQUETA[paso]}</Etiqueta>
            </div>
            <Miniatura url={fotos.get(i.foto_url ?? "")} alt="Tu foto del reporte" />
            {i.evidencia && <p className="mt-2 text-sm"><strong>Trabajo realizado:</strong> {i.evidencia}</p>}
            <Miniatura url={fotos.get(i.evidencia_foto ?? "")} alt="Evidencia del trabajo" />
            <ol className="mt-3 grid grid-cols-5 gap-1" aria-label="Seguimiento">
              {ETIQUETA.map((e, n) => (
                <li key={e} className="text-center text-[10px] font-semibold">
                  <div className={`mb-1 h-2 ${n <= paso ? "bg-green" : "bg-track"}`} />
                  {e}
                </li>
              ))}
            </ol>
          </Tarjeta>
        );
      })}
    </>
  );
}
