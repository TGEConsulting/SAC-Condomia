import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { PanelFinanzas } from "@/app/finanzas/vistas";
import { Tarjeta } from "../tarjeta";
import { crearIncidenciaComite } from "./acciones";

const TONO: Record<string, string> = { nueva: "ambar", asignada: "azul", en_proceso: "azul", resuelta: "verde", cerrada: "gris" };
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).replace("_", " ");

/** Sección del comité dentro de la aplicación del residente: reporte financiero de solo lectura e incidencias del comité. */
export default async function ComiteResidente({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; anio?: string; ok?: string; error?: string }>;
}) {
  const { vista, anio, ok, error } = await searchParams;
  const { supabase, condominioId, comite } = await contextoRol(["residente"]);
  if (!comite) redirect("/residente");
  const a = Number(anio);
  const { data: incidencias } = await supabase
    .from("incidencias")
    .select("id, categoria, prioridad, estado, ubicacion, creado_en")
    .eq("condominio_id", condominioId)
    .eq("origen", "comite")
    .order("creado_en", { ascending: false })
    .limit(10);

  return (
    <>
      <div>
        <h1 className="text-2xl">Comité</h1>
        <p className="text-sm text-mute">Reporte financiero del condominio, solo para consulta. Los gastos los aprueba el Presidente.</p>
      </div>

      <PanelFinanzas
        supabase={supabase}
        condominioId={condominioId}
        base="/residente/comite"
        anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : Number(hoyISO().slice(0, 4))}
        vista={vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
      />

      <h2 id="incidencias" className="scroll-mt-24 pt-2 text-2xl">
        Incidencias del comité
      </h2>
      {ok && (
        <p role="status" className="border-2 border-navy bg-green-soft p-3 text-sm font-semibold">
          Incidencia enviada a la administración.
        </p>
      )}
      {error && (
        <p role="alert" className="border-2 border-navy bg-amber-soft p-3 text-sm font-semibold">
          No se pudo enviar la incidencia. Intenta de nuevo.
        </p>
      )}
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

      <Tarjeta titulo="Últimas incidencias del comité">
        {incidencias?.length ? (
          <ul className="text-sm">
            {incidencias.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span>
                  <span className="block font-semibold">{i.categoria}</span>
                  <span className="block text-mute">
                    {[fechaCorta(i.creado_en), i.ubicacion, `Prioridad ${i.prioridad}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Etiqueta tono={TONO[i.estado] ?? "gris"}>{mayuscula(i.estado)}</Etiqueta>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">El comité no ha levantado incidencias.</p>
        )}
      </Tarjeta>
    </>
  );
}
