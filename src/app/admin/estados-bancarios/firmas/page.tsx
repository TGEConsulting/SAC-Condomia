import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { AvisoTexto } from "@/app/aviso-texto";
import { BotonImprimir } from "./imprimir";

export const metadata = { title: "Firmas de estados del banco · Administración" };

type Firma = { id: string; aviso_id: string; unidad: string; nombre: string; correo: string; telefono: string | null; firma: string; hash_documento: string | null; ip: string | null; agente: string | null; firmado_en: string };

/** Constancias de aviso de privacidad firmado: una hoja por firma, lista para imprimir o guardar como PDF. `?unidad=` o `?id=` filtran. */
export default async function ConstanciasFirmadas({ searchParams }: { searchParams: Promise<{ unidad?: string; id?: string }> }) {
  const { unidad, id } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();

  let consulta = supabase
    .from("firmas_aviso")
    .select("id, aviso_id, unidad, nombre, correo, telefono, firma, hash_documento, ip, agente, firmado_en")
    .eq("condominio_id", condominioId)
    .order("unidad")
    .order("firmado_en");
  if (id) consulta = consulta.eq("id", id);
  else if (unidad) consulta = consulta.eq("unidad", unidad);
  const { data } = await consulta;
  const firmas = (data ?? []) as Firma[];

  const ids = [...new Set(firmas.map((f) => f.aviso_id))];
  const { data: avisos } = ids.length ? await supabase.from("avisos_condominio").select("id, titulo, contenido").in("id", ids) : { data: [] };
  const aviso = new Map(((avisos ?? []) as { id: string; titulo: string; contenido: string }[]).map((a) => [a.id, a]));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 print:hidden">
        <a href="/admin/estados-bancarios" className="inline-flex min-h-11 items-center text-sm underline">
          ← Estados de cuenta del banco
        </a>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-mute">{firmas.length} constancia(s). Elige «Guardar como PDF» al imprimir.</p>
          <BotonImprimir>Imprimir / guardar PDF</BotonImprimir>
        </div>
      </div>

      {firmas.length === 0 && <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay avisos firmados{unidad ? ` de la unidad ${unidad}` : ""}.</p>}

      {firmas.map((f) => {
        const a = aviso.get(f.aviso_id);
        return (
          <article key={f.id} className="mb-6 break-after-page border-2 border-navy bg-surface p-6 print:mb-0 print:border-0 print:p-0">
            <header className="mb-4 border-b border-line pb-3">
              <p className="font-extrabold">{condominio.nombre}</p>
              <p className="text-sm text-mute">Constancia de aviso de privacidad firmado</p>
            </header>
            {a && (
              <>
                <h2 className="mb-2 text-base">{a.titulo}</h2>
                <AvisoTexto contenido={a.contenido} />
              </>
            )}
            <section className="mt-6 break-inside-avoid border-t-2 border-navy pt-4">
              <p className="mb-2 text-sm font-extrabold">Firmado digitalmente</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.firma} alt={`Firma de ${f.nombre}`} className="mb-3 h-24 max-w-xs border border-line bg-white object-contain" />
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="font-semibold text-mute">Nombre</dt>
                <dd>{f.nombre}</dd>
                <dt className="font-semibold text-mute">Unidad</dt>
                <dd>{f.unidad}</dd>
                <dt className="font-semibold text-mute">Correo</dt>
                <dd className="break-all">{f.correo}</dd>
                {f.telefono && (
                  <>
                    <dt className="font-semibold text-mute">Teléfono</dt>
                    <dd>{f.telefono}</dd>
                  </>
                )}
                <dt className="font-semibold text-mute">Fecha y hora</dt>
                <dd>{fechaHora(f.firmado_en)}</dd>
                {f.ip && (
                  <>
                    <dt className="font-semibold text-mute">IP</dt>
                    <dd>{f.ip}</dd>
                  </>
                )}
                {f.hash_documento && (
                  <>
                    <dt className="font-semibold text-mute">Huella del documento (SHA-256)</dt>
                    <dd className="break-all font-mono text-xs">{f.hash_documento}</dd>
                  </>
                )}
              </dl>
              <p className="mt-3 text-xs text-mute">El firmante declaró haber leído y entendido el aviso y otorgó su consentimiento. Generado por SAC Condomia.</p>
            </section>
          </article>
        );
      })}
    </div>
  );
}
