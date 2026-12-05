import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { Etiqueta } from "@/app/admin/ui";
import { Tarjeta } from "@/app/residente/tarjeta";

const ESTADO: Record<string, string> = { resuelta: "Resuelta", cerrada: "Cerrada" };

export default async function Historial() {
  const { supabase, user } = await contextoRol(["proveedor"]);
  const { data } = await supabase.from("incidencias").select("*").eq("proveedor_id", user.id).in("estado", ["resuelta", "cerrada"]).order("creado_en", { ascending: false }).limit(50);
  const fotos = await urlsFirmadas(supabase, (data ?? []).map((o) => o.evidencia_foto));
  return (
    <>
      <h1 className="text-2xl">Historial</h1>
      {(data ?? []).length === 0 && (
        <Tarjeta>
          <p className="text-mute">Aún no has completado órdenes.</p>
        </Tarjeta>
      )}
      {(data ?? []).map((o) => (
        <Tarjeta key={o.id}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-extrabold">
                {o.numero ? `#${o.numero} · ` : ""}
                {o.categoria}
              </p>
              <p className="text-sm text-mute">
                {o.ubicacion ?? "Sin ubicación"} · {fechaCorta(o.creado_en)}
              </p>
            </div>
            <Etiqueta tono="verde">{ESTADO[o.estado] ?? o.estado}</Etiqueta>
          </div>
          {o.evidencia && <p className="mt-2 break-words text-sm">{o.evidencia}</p>}
          <Miniatura url={fotos.get(o.evidencia_foto ?? "")} alt="Foto de evidencia" />
        </Tarjeta>
      ))}
    </>
  );
}
