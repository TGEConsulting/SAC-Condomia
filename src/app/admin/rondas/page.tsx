import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { Etiqueta, Titulo } from "../ui";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Rondas de vigilancia · Administración" };

export default async function Rondas() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("rondas")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("iniciada_en", { ascending: false })
    .limit(30);

  const ids = [...new Set(data?.map((r) => r.vigilante_id))];
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
  const nombres = new Map(perfiles?.map((p) => [p.id, p.nombre]));
  const urls = await urlsFirmadas(supabase, (data ?? []).flatMap((r) => [...(r.fotos as string[]), r.firma]));

  return (
    <>
      <Titulo>Rondas de vigilancia</Titulo>
      {data?.length ? (
        <Renglones className="max-w-4xl">
          {data.map((r) => {
            const puntos = r.puntos as { nombre: string; ok: boolean }[];
            return (
              <Renglon
                key={r.id}
                titulo={fechaHora(r.iniciada_en)}
                detalle={`${nombres.get(r.vigilante_id) ?? "Vigilante"} · ${puntos.filter((p) => p.ok).length} de ${puntos.length} puntos${r.novedad ? " · con novedad" : ""}`}
                estado={<Etiqueta tono={r.cerrada_en ? "verde" : "ambar"}>{r.cerrada_en ? "Cerrada" : "En curso"}</Etiqueta>}
              >
                {r.cerrada_en && <p className="text-mute">Se cerró el {fechaHora(r.cerrada_en)}</p>}
                {puntos.some((p) => !p.ok) && <p className="mt-1">Sin marcar: {puntos.filter((p) => !p.ok).map((p) => p.nombre).join(", ")}</p>}
                {r.novedad && <p className="mt-1"><strong>Novedad:</strong> {r.novedad}</p>}
                <div className="flex flex-wrap gap-3">
                  {(r.fotos as string[]).map((f) => (
                    <Miniatura key={f} url={urls.get(f)} alt="Foto de la ronda" />
                  ))}
                  <Miniatura url={urls.get(r.firma ?? "")} alt="Firma del vigilante" />
                </div>
              </Renglon>
            );
          })}
        </Renglones>
      ) : (
        <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay rondas.</p>
      )}
    </>
  );
}
