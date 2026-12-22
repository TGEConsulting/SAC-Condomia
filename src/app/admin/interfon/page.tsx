import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, ESTADO_LLAMADA, estadoVisible, MOTIVOS, type Llamada } from "@/lib/interfon";
import { celda, Etiqueta, Paginas, Tabla, Titulo } from "../ui";

export const metadata = { title: "Interfón de caseta · Administración" };

const POR_PAGINA = 50;

/** Bitácora de llamadas: quién respondió y cuándo. Los mensajes no aparecen aquí; la base tampoco se los entrega a la administración. */
export default async function BitacoraInterfon({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const pagina = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  const { data, count } = await supabase
    .from("interfon_llamadas")
    .select(COLUMNAS_LLAMADA, { count: "exact" })
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  const llamadas = (data ?? []) as unknown as Llamada[];
  const ids = llamadas.map((l) => l.id);
  // Los nombres los da una función que solo contesta a la administración; la tabla no los entrega a nadie.
  const [{ data: nombres }, { data: entradas }] = await Promise.all([
    supabase.rpc("interfon_personas", { p_llamadas: ids }),
    supabase.from("visitas").select("interfon_llamada_id, visitante").in("interfon_llamada_id", ids),
  ]);
  const personas = new Map(((nombres ?? []) as { id: string; llamo: string | null; respondio: string | null }[]).map((p) => [p.id, p]));
  const entrada = new Map(((entradas ?? []) as { interfon_llamada_id: string; visitante: string }[]).map((v) => [v.interfon_llamada_id, v.visitante]));
  const ahora = ahoraMs();
  const total = count ?? 0;

  return (
    <>
      <Titulo>Interfón de caseta</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Llamadas de la caseta a las casas y su respuesta. Los mensajes entre la caseta y cada casa no se muestran aquí.</p>
      <Tabla columnas={["Fecha", "Casa", "Quién llega", "Motivo", "Respuesta", "Respondió", "Entrada registrada", "Llamó"]} vacio="Aún no hay llamadas.">
        {llamadas.map((l) => {
          const e = ESTADO_LLAMADA[estadoVisible(l, ahora)];
          return (
            <tr key={l.id}>
              <td className={celda}>{fechaHora(l.creado_en)}</td>
              <td className={`${celda} font-extrabold`}>{l.unidad}</td>
              <td className={celda}>{l.visitante}</td>
              <td className={celda}>{MOTIVOS[l.motivo] ?? l.motivo}</td>
              <td className={celda}>
                <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                {l.intentos > 1 && <span className="block text-xs text-mute">{l.intentos} intentos</span>}
              </td>
              <td className={celda}>{l.respondida_en ? `${personas.get(l.id)?.respondio ?? "Residente"} · ${fechaHora(l.respondida_en)}` : "—"}</td>
              <td className={celda}>
                {l.usada_en ? fechaHora(l.usada_en) : "—"}
                {entrada.has(l.id) && <span className="block text-xs text-mute">{entrada.get(l.id)}</span>}
              </td>
              <td className={celda}>{personas.get(l.id)?.llamo ?? "Vigilancia"}</td>
            </tr>
          );
        })}
      </Tabla>
      <Paginas
        p={{ pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), total, primera: total ? (pagina - 1) * POR_PAGINA + 1 : 0, ultima: Math.min(pagina * POR_PAGINA, total) }}
        enlace={(n) => `/admin/interfon${n > 1 ? `?pagina=${n}` : ""}`}
        etiqueta="Páginas de llamadas"
        className="mt-4"
      />
    </>
  );
}
