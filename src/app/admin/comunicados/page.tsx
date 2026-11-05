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

  // Confirmaciones de lectura: quién ya confirmó y quién falta entre los residentes activos
  const conLectura = (data ?? []).filter((c) => c.confirmar_lectura).map((c) => c.id);
  const [{ data: lecturas }, { data: residentes }] = conLectura.length
    ? await Promise.all([
        supabase.from("comunicado_lecturas").select("comunicado_id, user_id, leido_en").in("comunicado_id", conLectura),
        supabase.from("inscripciones").select("user_id, unidad").eq("condominio_id", condominioId).eq("rol", "residente").eq("estado", "activo"),
      ])
    : [{ data: [] }, { data: [] }];
  const ids = [...new Set((residentes ?? []).map((r) => r.user_id))];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombre = new Map((perfiles ?? []).map((x) => [x.id, x.nombre as string]));
  const unidadDe = new Map((residentes ?? []).map((r) => [r.user_id, r.unidad as string | null]));
  const etiqueta = (uid: string) => `${nombre.get(uid) ?? "Residente"}${unidadDe.get(uid) ? ` · Unidad ${unidadDe.get(uid)}` : ""}`;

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
                {c.confirmar_lectura && (() => {
                  const leyeron = (lecturas ?? []).filter((l) => l.comunicado_id === c.id);
                  const quienes = new Set(leyeron.map((l) => l.user_id));
                  const faltan = ids.filter((u) => !quienes.has(u));
                  return (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold">
                        <Etiqueta tono="azul">
                          Confirmaron {leyeron.length} de {ids.length} residentes
                        </Etiqueta>
                      </summary>
                      <div className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                        <div>
                          <p className="font-extrabold">Ya confirmaron</p>
                          {leyeron.length ? (
                            <ul className="mt-1 space-y-1">
                              {leyeron.map((l) => (
                                <li key={l.user_id}>
                                  {etiqueta(l.user_id)} <span className="text-mute">· {fechaCorta(l.leido_en)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-mute">Nadie todavía.</p>
                          )}
                        </div>
                        <div>
                          <p className="font-extrabold">Faltan</p>
                          {faltan.length ? (
                            <ul className="mt-1 space-y-1">
                              {faltan.map((u) => (
                                <li key={u}>{etiqueta(u)}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-mute">Todos confirmaron.</p>
                          )}
                        </div>
                      </div>
                    </details>
                  );
                })()}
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
