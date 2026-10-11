import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { publicarComunicado } from "../acciones";
import { botonPrimario, campo, Etiqueta, Titulo } from "../ui";

export default async function Comunicados() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("comunicados")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false });

  return (
    <>
      <Titulo>Comunicados</Titulo>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <form action={publicarComunicado} className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Nuevo comunicado</h2>
          <label className="block">
            <span className="text-sm font-semibold">Título</span>
            <input name="titulo" required className={campo} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Mensaje</span>
            <textarea name="cuerpo" rows={5} className={`${campo} py-2`} />
          </label>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" name="confirmar" className="size-5 accent-[#8cc56f]" />
            Solicitar confirmación de lectura
          </label>
          <button className={botonPrimario}>Publicar</button>
        </form>

        <ul className="space-y-3">
          {data?.length ? (
            data.map((c) => (
              <li key={c.id} className="border-2 border-navy bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">{c.titulo}</p>
                  <span className="text-sm text-mute">{fechaCorta(c.creado_en)}</span>
                </div>
                {c.cuerpo && <p className="mt-1 whitespace-pre-line text-sm">{c.cuerpo}</p>}
                {c.confirmar_lectura && (
                  <div className="mt-2">
                    <Etiqueta tono="azul">Pide confirmación de lectura</Etiqueta>
                  </div>
                )}
              </li>
            ))
          ) : (
            <li className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay comunicados.</li>
          )}
        </ul>
      </div>
    </>
  );
}
