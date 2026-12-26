import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { Etiqueta } from "@/app/admin/ui";
import { Tarjeta } from "@/app/residente/tarjeta";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Historial · Proveedor" };

const fotosDe = (o: { evidencia_foto: string | null; evidencia_fotos: string[] | null }) => (o.evidencia_fotos?.length ? o.evidencia_fotos : o.evidencia_foto ? [o.evidencia_foto] : []);
const ESTADO: Record<string, string> = { resuelta: "Resuelta", cerrada: "Cerrada" };

export default async function Historial() {
  const { supabase, user } = await contextoRol(["proveedor"]);
  const { data } = await supabase.from("incidencias").select("*").eq("proveedor_id", user.id).in("estado", ["resuelta", "cerrada"]).order("creado_en", { ascending: false }).limit(50);
  const fotos = await urlsFirmadas(supabase, (data ?? []).flatMap((o) => [o.evidencia_foto, ...(o.evidencia_fotos ?? [])]));
  return (
    <>
      <h1 className="text-2xl">Historial</h1>
      {(data ?? []).length === 0 && (
        <Tarjeta>
          <p className="text-mute">Aún no has completado órdenes.</p>
        </Tarjeta>
      )}
      {!!data?.length && (
        <Renglones>
          {data.map((o) => (
            <Renglon key={o.id} titulo={`${o.numero ? `#${o.numero} · ` : ""}${o.categoria}`} detalle={`${o.ubicacion ?? "Sin ubicación"} · ${fechaCorta(o.creado_en)}`} estado={<Etiqueta tono="verde">{ESTADO[o.estado] ?? o.estado}</Etiqueta>}>
              {o.descripcion && <p className="text-mute [overflow-wrap:anywhere]">Pedido: {o.descripcion}</p>}
              <p className="[overflow-wrap:anywhere]">{o.evidencia ? `Trabajo realizado: ${o.evidencia}` : "Sin descripción del trabajo."}</p>
              <div className="flex flex-wrap gap-2">
                {fotosDe(o).map((r: string, n: number) => <Miniatura key={r} url={fotos.get(r)} alt={`Foto de evidencia ${n + 1}`} />)}
              </div>
            </Renglon>
          ))}
        </Renglones>
      )}
    </>
  );
}
