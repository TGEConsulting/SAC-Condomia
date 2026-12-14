import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Tarjeta } from "../tarjeta";
import { Regreso } from "../regreso";

export const metadata = { title: "Documentos · Residente" };

const CATEGORIAS: Record<string, string> = { reglamento: "Reglamento", acta: "Acta", contrato: "Contrato", informe: "Informe", otro: "Otro" };

export default async function DocumentosResidente() {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const { data } = await supabase.from("documentos").select("id, titulo, categoria, ruta, creado_en").eq("condominio_id", condominioId).eq("visible_residentes", true).order("creado_en", { ascending: false });
  const docs = data ?? [];
  const enlaces = new Map<string, string>();
  for (const d of docs) {
    const { data: u } = await supabase.storage.from("documentos").createSignedUrl(d.ruta, 3600);
    if (u?.signedUrl) enlaces.set(d.id, u.signedUrl);
  }
  return (
    <>
    <Regreso href="/residente/comunidad">Comunidad</Regreso>
    <Tarjeta titulo="Documentos del condominio" principal>
      {docs.length === 0 ? (
        <p className="text-mute">Aún no hay documentos publicados.</p>
      ) : (
        <ul className="space-y-3">
          {docs.map((d) => (
            <li key={d.id} className="border-b border-line pb-3">
              {enlaces.get(d.id) ? (
                <a href={enlaces.get(d.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-extrabold underline">
                  {d.titulo}
                </a>
              ) : (
                <span className="font-extrabold">{d.titulo} <span className="font-normal text-mute">(no disponible por ahora)</span></span>
              )}
              <p className="text-sm text-mute">
                {CATEGORIAS[d.categoria] ?? d.categoria} · {fechaCorta(d.creado_en)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
    </>
  );
}
