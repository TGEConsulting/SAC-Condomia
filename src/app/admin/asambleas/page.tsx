import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { videoActivo } from "@/lib/asamblea-video";
import { crearAsamblea } from "../asambleas-acciones";
import { BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Asambleas y votaciones · Administración" };

const ESTADO: Record<string, [string, string]> = { programada: ["Programada", "ambar"], en_curso: ["En curso", "verde"], cerrada: ["Cerrada", "gris"], cancelada: ["Cancelada", "rojo"] };

export default async function Asambleas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data } = await supabase.from("asambleas").select("id, titulo, tipo, fecha, estado, quorum_pct").eq("condominio_id", condominioId).order("fecha", { ascending: false });

  return (
    <>
      <Titulo>Asambleas y votaciones</Titulo>
      <Aviso ok={ok} error={error} />
      <details className="mb-6 max-w-4xl border-2 border-navy bg-surface" open={!data?.length}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
          <h2 className="text-lg">Nueva asamblea</h2>
        </summary>
      <form action={crearAsamblea} className="grid gap-3 border-t border-line p-4 md:grid-cols-2">
        <label className="block text-sm font-semibold md:col-span-2">
          Título
          <input name="titulo" required placeholder="Asamblea ordinaria 2026" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Fecha y hora
          <input name="fecha" type="datetime-local" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            <option value="ordinaria">Ordinaria</option>
            <option value="extraordinaria">Extraordinaria</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Lugar o enlace
          <input name="lugar" placeholder="Salón de usos múltiples" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Quórum requerido (% de unidades)
          <input name="quorum" type="number" inputMode="numeric" min={1} max={100} defaultValue={50} className={campo} />
        </label>
        <label className="block text-sm font-semibold md:col-span-2">
          Descripción (opcional)
          <input name="descripcion" className={campo} />
        </label>
        {videoActivo(condominio.modulos) && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold md:col-span-2">
            <input type="checkbox" name="video" className="size-5 accent-green" />
            Con videoconferencia: las casas entran y votan desde Condomia
          </label>
        )}
        <BotonEnvio className={`${botonPrimario} md:justify-self-start`} pendiente="Creando…">
          Crear asamblea
        </BotonEnvio>
      </form>
      </details>

      <Tabla columnas={["Asamblea", "Fecha", "Tipo", "Quórum", "Estado"]} vacio="Aún no hay asambleas.">
        {(data ?? []).map((a) => (
          <tr key={a.id}>
            <FilaCorta titulo={a.titulo} detalle={fechaHora(a.fecha)} estado={<Etiqueta tono={ESTADO[a.estado]?.[1] ?? "gris"}>{ESTADO[a.estado]?.[0] ?? a.estado}</Etiqueta>} />
            <td className={celda}>
              <Link href={`/admin/asambleas/${a.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                {a.titulo}
              </Link>
            </td>
            <td className={celda}>{fechaHora(a.fecha)}</td>
            <td className={`${celda} capitalize`}>{a.tipo}</td>
            <td className={celda}>{Number(a.quorum_pct)} %</td>
            <td className={celda}>
              <Etiqueta tono={ESTADO[a.estado]?.[1] ?? "gris"}>{ESTADO[a.estado]?.[0] ?? a.estado}</Etiqueta>
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
