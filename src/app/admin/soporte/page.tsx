import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { crearTicket } from "../acciones";
import { BotonEnvio } from "../componentes";
import { botonPrimario, campo, Etiqueta, Titulo } from "../ui";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Soporte · Administración" };

const TONO: Record<string, string> = { abierto: "ambar", en_proceso: "azul", resuelto: "verde" };

export default async function Soporte() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("tickets")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false });

  return (
    <>
      <Titulo>Soporte</Titulo>
      <div className="grid max-w-3xl gap-6">
        <details className="self-start border-2 border-navy bg-surface" open={!data?.length}>
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
            <h2 className="text-lg">Nuevo ticket para TGE</h2>
          </summary>
        <form action={crearTicket} className="space-y-4 border-t border-line p-4">
          <label className="block">
            <span className="text-sm font-semibold">Asunto</span>
            <input name="asunto" required className={campo} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Descripción</span>
            <textarea name="descripcion" rows={4} className={`${campo} py-2`} />
          </label>
          <BotonEnvio className={botonPrimario} pendiente="Enviando…">Enviar</BotonEnvio>
        </form>
        </details>
        <Renglones>
          {data?.length ? (
            data.map((t) => (
              <Renglon key={t.id} titulo={t.asunto} detalle={fechaCorta(t.creado_en)} estado={<Etiqueta tono={TONO[t.estado]}><span className="inline-block first-letter:uppercase">{t.estado.replace("_", " ")}</span></Etiqueta>}>
                <p className="whitespace-pre-line [overflow-wrap:anywhere]">{t.descripcion || "Sin descripción."}</p>
              </Renglon>
            ))
          ) : (
            <li className="p-4 text-mute">No has enviado tickets.</li>
          )}
        </Renglones>
      </div>
    </>
  );
}
