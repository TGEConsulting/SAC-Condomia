import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { crearTicket } from "../acciones";
import { BotonEnvio } from "../componentes";
import { botonPrimario, campo, Etiqueta, Titulo } from "../ui";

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
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <form action={crearTicket} className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Nuevo ticket para TGE</h2>
          <label className="block">
            <span className="text-sm font-semibold">Asunto</span>
            <input name="asunto" required className={campo} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Descripción</span>
            <textarea name="descripcion" rows={4} className={`${campo} py-2`} />
          </label>
          <BotonEnvio className={botonPrimario}>Enviar</BotonEnvio>
        </form>
        <ul className="space-y-3">
          {data?.length ? (
            data.map((t) => (
              <li key={t.id} className="border-2 border-navy bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">{t.asunto}</p>
                  <Etiqueta tono={TONO[t.estado]}>{t.estado.replace("_", " ")}</Etiqueta>
                </div>
                <p className="text-sm text-mute">{fechaCorta(t.creado_en)}</p>
                {t.descripcion && <p className="mt-1 text-sm">{t.descripcion}</p>}
              </li>
            ))
          ) : (
            <li className="border-2 border-navy bg-surface p-4 text-mute">No has enviado tickets.</li>
          )}
        </ul>
      </div>
    </>
  );
}
