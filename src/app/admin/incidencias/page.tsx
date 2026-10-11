import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { asignarProveedor, cambiarIncidencia } from "../acciones";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

const FLUJO = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const ETIQUETA: Record<string, string> = {
  nueva: "Nueva",
  asignada: "Asignada",
  en_proceso: "En proceso",
  resuelta: "Resuelta",
  cerrada: "Cerrada",
};
const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };

export default async function Incidencias() {
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data }, { data: provs }] = await Promise.all([
    supabase.from("incidencias").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(100),
    supabase.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "proveedor").eq("estado", "activo"),
  ]);
  const ids = [...new Set([...(provs?.map((p) => p.user_id) ?? []), ...(data?.map((i) => i.proveedor_id).filter(Boolean) ?? [])])];
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
  const nombres = new Map(perfiles?.map((p) => [p.id, p.nombre]));
  const proveedores = [...new Set(provs?.map((p) => p.user_id))];
  const fotos = await urlsFirmadas(supabase, (data ?? []).flatMap((i) => [i.foto_url, i.evidencia_foto]));

  return (
    <>
      <Titulo>Incidencias</Titulo>
      <Tabla columnas={["Fecha", "Categoría", "Ubicación", "Prioridad", "Estado", "Proveedor", "Avanzar"]} vacio="Aún no hay incidencias.">
        {(data ?? []).map((i) => {
          const sig = FLUJO[FLUJO.indexOf(i.estado) + 1];
          return (
            <tr key={i.id}>
              <td className={celda}>{fechaCorta(i.creado_en)}</td>
              <td className={celda}>
                <p className="font-extrabold">{i.categoria}</p>
                {i.descripcion && <p className="text-mute">{i.descripcion}</p>}
                <Miniatura url={fotos.get(i.foto_url ?? "")} alt="Foto del reporte" />
                {i.evidencia && <p className="mt-2 text-sm"><strong>Evidencia:</strong> {i.evidencia}</p>}
                <Miniatura url={fotos.get(i.evidencia_foto ?? "")} alt="Foto de evidencia del proveedor" />
              </td>
              <td className={celda}>{i.ubicacion ?? "—"}</td>
              <td className={celda}>
                <Etiqueta tono={PRIORIDAD[i.prioridad]}>{i.prioridad}</Etiqueta>
              </td>
              <td className={celda}>
                <Etiqueta tono={i.estado === "cerrada" || i.estado === "resuelta" ? "verde" : "azul"}>
                  {ETIQUETA[i.estado]}
                </Etiqueta>
              </td>
              <td className={celda}>
                {i.proveedor_id && <p className="font-semibold">{nombres.get(i.proveedor_id) ?? "Asignado"}</p>}
                {(i.estado === "nueva" || i.estado === "asignada") && proveedores.length > 0 && (
                  <form action={asignarProveedor.bind(null, i.id)} className="flex gap-1">
                    <select name="proveedor" aria-label="Proveedor" className="min-h-11 border-2 border-navy bg-bg px-2 text-sm">
                      {proveedores.map((p) => (
                        <option key={p} value={p}>
                          {nombres.get(p) ?? "Proveedor"}
                        </option>
                      ))}
                    </select>
                    <button className="min-h-11 border-2 border-navy px-2 text-sm font-extrabold">Asignar</button>
                  </form>
                )}
                {!i.proveedor_id && proveedores.length === 0 && <span className="text-mute">—</span>}
              </td>
              <td className={celda}>
                {sig && !(i.proveedor_id && (i.estado === "asignada" || i.estado === "en_proceso")) && (
                  <form action={cambiarIncidencia.bind(null, i.id, sig)}>
                    <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">
                      Pasar a {ETIQUETA[sig].toLowerCase()}
                    </button>
                  </form>
                )}
              </td>
            </tr>
          );
        })}
      </Tabla>
    </>
  );
}
