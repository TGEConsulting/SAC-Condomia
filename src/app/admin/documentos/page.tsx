import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { alternarVisible, eliminarDocumento, subirDocumento } from "../documentos-acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Documentos · Administración" };

const CATEGORIAS: Record<string, string> = { reglamento: "Reglamento", acta: "Acta", contrato: "Contrato", informe: "Informe", otro: "Otro" };

export default async function Documentos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("documentos").select("id, titulo, categoria, ruta, visible_residentes, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false });
  const docs = data ?? [];
  const enlaces = new Map<string, string>();
  for (const d of docs) {
    const { data: u } = await supabase.storage.from("documentos").createSignedUrl(d.ruta, 3600);
    if (u?.signedUrl) enlaces.set(d.id, u.signedUrl);
  }

  return (
    <>
      <Titulo>Documentos</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Reglamento, actas, contratos e informes en un solo lugar. Los marcados como visibles los ven los residentes en su app; los demás solo la administración.
      </p>
      <details className="mb-6 max-w-4xl border-2 border-navy bg-surface" open={!docs.length}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
          <span>Subir un documento</span>
        </summary>
      <form action={subirDocumento} className="grid gap-3 border-t border-line p-4 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end">
        <label className="block text-sm font-semibold">
          Nombre
          <input name="titulo" required placeholder="Reglamento interno 2026" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="categoria" className={campo}>
            {Object.entries(CATEGORIAS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Archivo (PDF o imagen, máx. 10 MB)
          <input name="archivo" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" required className={campo} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Subiendo…">
          Subir
        </BotonEnvio>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold md:col-span-4">
          <input type="checkbox" name="visible" defaultChecked className="size-5 accent-green" />
          Visible para los residentes
        </label>
      </form>
      </details>

      <Tabla columnas={["Documento", "Tipo", "Subido", "Visibilidad", ""]} vacio="Aún no hay documentos. Sube el reglamento para empezar.">
        {docs.map((d) => (
          <tr key={d.id}>
            <FilaCorta titulo={d.titulo} detalle={`${CATEGORIAS[d.categoria] ?? d.categoria} · ${fechaCorta(d.creado_en)}`} estado={<Etiqueta tono={d.visible_residentes ? "verde" : "gris"}>{d.visible_residentes ? "Visible" : "Oculto"}</Etiqueta>} />
            <td className={celda}>
              {enlaces.get(d.id) ? (
                <a href={enlaces.get(d.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center break-words font-semibold underline">
                  {d.titulo}
                </a>
              ) : (
                d.titulo
              )}
            </td>
            <td className={celda}>{CATEGORIAS[d.categoria] ?? d.categoria}</td>
            <td className={celda}>{fechaCorta(d.creado_en)}</td>
            <td className={celda}>
              <form action={alternarVisible.bind(null, d.id, !d.visible_residentes)} className="flex flex-col items-end gap-1 md:items-start">
                <Etiqueta tono={d.visible_residentes ? "verde" : "gris"}>{d.visible_residentes ? "Residentes lo ven" : "Solo administración"}</Etiqueta>
                <BotonEnvio className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold" pendiente="Guardando…">
                  {d.visible_residentes ? "Ocultar a residentes" : "Mostrar a residentes"}
                </BotonEnvio>
              </form>
            </td>
            <td className={celda}>
              <form action={eliminarDocumento.bind(null, d.id)}>
                <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold text-red" mensaje={`¿Eliminar «${d.titulo}»? No se puede deshacer.`}>
                  Eliminar
                </BotonConfirmar>
              </form>
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
