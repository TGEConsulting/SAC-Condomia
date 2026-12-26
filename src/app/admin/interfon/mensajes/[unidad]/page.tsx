import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { COLUMNAS_MENSAJE, NOMBRE_LADO, type Mensaje } from "@/lib/interfon";
import { AudioMensaje, ETIQUETA_VOZ } from "@/app/interfon/voz-mensaje";
import { celda, Paginas, Tabla, Titulo } from "../../../ui";
import { conFiltros, finDia, FormFiltros, inicioDia, leerFiltros } from "../../filtros";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Mensajes del interfón · Administración" };

const POR_PAGINA = 50;

/** Mensajes entre la caseta y una casa, del más reciente al más antiguo. Solo lectura: abrirlos no los marca como leídos. */
export default async function MensajesDeCasa({ params, searchParams }: { params: Promise<{ unidad: string }>; searchParams: Promise<{ pagina?: string; desde?: string; hasta?: string }> }) {
  const unidad = decodeURIComponent((await params).unidad);
  const sp = await searchParams;
  const f = { ...leerFiltros(sp), casa: "" };
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  let consulta = supabase.from("interfon_mensajes").select(COLUMNAS_MENSAJE, { count: "exact" }).eq("condominio_id", condominioId).eq("unidad", unidad);
  if (f.desde) consulta = consulta.gte("creado_en", inicioDia(f.desde));
  if (f.hasta) consulta = consulta.lte("creado_en", finDia(f.hasta));
  const { data, count, error } = await consulta.order("creado_en", { ascending: false }).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  const mensajes = (data ?? []) as Mensaje[];
  const total = count ?? 0;
  const base = `/admin/interfon/mensajes/${encodeURIComponent(unidad)}`;

  return (
    <>
      <Titulo>Mensajes con la casa {unidad}</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Solo lectura. La caseta y la casa ven en su chat que la administración puede leerlos.</p>
      <FormFiltros accion={base} f={f} conCasa={false} />
      <Tabla
        columnas={["Fecha", "Escribió", "Mensaje"]}
        vacio={error ? "No se pudieron leer los mensajes. Vuelve a cargar la página." : f.desde || f.hasta ? "No hay mensajes con esta casa en esas fechas." : "No hay mensajes con esta casa."}
      >
        {mensajes.map((m) => (
          <tr key={m.id}>
            <FilaCorta titulo={m.audio && m.texto === ETIQUETA_VOZ ? "Mensaje de voz" : m.texto} detalle={`${NOMBRE_LADO[m.de]} · ${fechaHora(m.creado_en)}`} />
            <td className={`${celda} whitespace-nowrap`}>{fechaHora(m.creado_en)}</td>
            <td className={`${celda} font-extrabold`}>{NOMBRE_LADO[m.de]}</td>
            <td className={celda}>
              {m.audio ? (
                <div className="max-w-xs">
                  {/* Si al grabar se reconoció lo dicho, el texto lo trae (igual que en el chat). */}
                  <AudioMensaje ruta={m.audio} segundos={m.segundos} mio={false} transcripcion={m.texto === ETIQUETA_VOZ ? "" : m.texto.replace(/^🎤\s*/, "")} />
                </div>
              ) : (
                <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.texto}</span>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas
        p={{ pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), total, primera: total ? (pagina - 1) * POR_PAGINA + 1 : 0, ultima: Math.min(pagina * POR_PAGINA, total) }}
        enlace={(n) => conFiltros(base, f, { pagina: n })}
        etiqueta="Páginas de mensajes"
        className="mt-4"
      />
    </>
  );
}
