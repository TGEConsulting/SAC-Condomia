import { contextoRol } from "@/lib/contexto";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { Resultados } from "@/app/resultados";
import { Tarjeta } from "@/app/residente/tarjeta";
import { cerrarEncuesta, crearEncuesta, crearIncidenciaComite } from "../acciones";

export default async function ComunidadComite() {
  const { supabase, condominioId } = await contextoRol(["comite"]);
  const { data: encuestas } = await supabase.from("encuestas").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(10);

  return (
    <>
      <Tarjeta titulo="Levantar una incidencia">
        <form action={crearIncidenciaComite} className="space-y-3">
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
            <input name="ubicacion" maxLength={120} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Descripción
            <textarea name="descripcion" rows={3} maxLength={2000} className={`${campo} py-2`} />
          </label>
          <button className={`${botonPrimario} w-full`}>Enviar a la administración</button>
        </form>
      </Tarjeta>

      <Tarjeta titulo="Nueva encuesta">
        <form action={crearEncuesta} className="space-y-3">
          <label className="block text-sm font-semibold">
            Pregunta
            <input name="pregunta" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Opciones (una por línea, de 2 a 6)
            <textarea name="opciones" rows={4} required className={`${campo} py-2`} />
          </label>
          <button className={`${botonPrimario} w-full`}>Publicar encuesta</button>
        </form>
      </Tarjeta>

      {encuestas?.map((e) => (
        <Tarjeta key={e.id}>
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="font-extrabold">{e.pregunta}</p>
            {e.abierta ? (
              <form action={cerrarEncuesta.bind(null, e.id)}>
                <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Cerrar</button>
              </form>
            ) : (
              <Etiqueta>Cerrada</Etiqueta>
            )}
          </div>
          <Resultados encuestaId={e.id} opciones={e.opciones as string[]} />
        </Tarjeta>
      ))}
    </>
  );
}
