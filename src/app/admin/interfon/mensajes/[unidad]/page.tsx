import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { NOMBRE_LADO, type Mensaje } from "@/lib/interfon";
import { celda, enlaceTactil, Paginas, Tabla, Titulo } from "../../../ui";

export const metadata = { title: "Mensajes del interfón · Administración" };

const POR_PAGINA = 50;

/** Mensajes entre la caseta y una casa, del más reciente al más antiguo. Solo lectura: abrirlos no los marca como leídos. */
export default async function MensajesDeCasa({ params, searchParams }: { params: Promise<{ unidad: string }>; searchParams: Promise<{ pagina?: string }> }) {
  const unidad = decodeURIComponent((await params).unidad);
  const pagina = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  const { data, count } = await supabase
    .from("interfon_mensajes")
    .select("id, de, texto, leido_en, creado_en", { count: "exact" })
    .eq("condominio_id", condominioId)
    .eq("unidad", unidad)
    .order("creado_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  const mensajes = (data ?? []) as Mensaje[];
  const total = count ?? 0;

  return (
    <>
      <Link href="/admin/interfon" className={`${enlaceTactil} text-sm`}>
        ← Interfón de caseta
      </Link>
      <Titulo>Mensajes con la casa {unidad}</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Solo lectura. La caseta y la casa ven en su chat que la administración puede leerlos.</p>
      <Tabla columnas={["Fecha", "Escribió", "Mensaje"]} vacio="No hay mensajes con esta casa.">
        {mensajes.map((m) => (
          <tr key={m.id}>
            <td className={`${celda} whitespace-nowrap`}>{fechaHora(m.creado_en)}</td>
            <td className={`${celda} font-extrabold`}>{NOMBRE_LADO[m.de]}</td>
            <td className={celda}>
              <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.texto}</span>
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas
        p={{ pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), total, primera: total ? (pagina - 1) * POR_PAGINA + 1 : 0, ultima: Math.min(pagina * POR_PAGINA, total) }}
        enlace={(n) => `/admin/interfon/mensajes/${encodeURIComponent(unidad)}${n > 1 ? `?pagina=${n}` : ""}`}
        etiqueta="Páginas de mensajes"
        className="mt-4"
      />
    </>
  );
}
