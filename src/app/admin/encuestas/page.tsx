import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Resultados } from "@/app/resultados";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { cerrarEncuestaAdmin, crearEncuestaAdmin } from "../encuestas-acciones";
import { cerrarCuestionario, publicarCuestionario } from "../cuestionarios-acciones";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { preguntasDe } from "@/lib/cuestionarios";
import { URL_SITIO } from "@/lib/envio";
import { QR } from "../qr";
import { Aviso, botonPrimario, campo, Etiqueta, Titulo } from "../ui";

export default async function Encuestas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: cuestionarios }, { data: conteo }] = await Promise.all([
    supabase.from("cuestionarios").select("id, titulo, abierto, cierra_en, creado_en, token").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase.from("cuestionario_respuestas").select("cuestionario_id, unidad, origen").eq("condominio_id", condominioId),
  ]);
  const { data } = await supabase.from("encuestas").select("id, pregunta, opciones, abierta, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(30);

  return (
    <>
      <Titulo>Encuestas</Titulo>
      <Aviso ok={ok} error={error} />

      <h2 className="mb-3 text-lg">Encuesta completa a residentes</h2>
      <form action={publicarCuestionario} className="mb-4 flex max-w-xl flex-wrap items-end gap-3 border-2 border-navy bg-surface p-4">
        <div className="w-full">
          <p className="font-extrabold">{TITULO_BOSQUE}</p>
          <p className="text-xs text-mute">{preguntasDe(ESTRUCTURA_BOSQUE).filter((p) => !p.sinNumero).length} preguntas en {ESTRUCTURA_BOSQUE.secciones.length} secciones (una por proyecto, prioridades, cuotas) · unos {ESTRUCTURA_BOSQUE.minutos} minutos. Se responde en la app, una vez por residente, y se descarga en Excel.</p>
        </div>
        <label className="block text-sm font-semibold">
          Fecha de cierre (opcional)
          <input name="cierra_en" type="date" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Publicando…">
          Publicar encuesta
        </BotonEnvio>
        <a href="/admin/encuestas/vista-previa" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-3 font-extrabold">
          Ver cómo se verá antes de publicar
        </a>
      </form>
      <div className="mb-8 grid max-w-3xl gap-3">
        {cuestionarios?.map((c) => {
          const mias = (conteo ?? []).filter((r) => r.cuestionario_id === c.id);
          const casas = new Set(mias.map((r) => r.unidad).filter(Boolean)).size;
          return (
            <div key={c.id} className="border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-extrabold">{c.titulo}</p>
                  <p className="text-xs text-mute">
                    {fechaCorta(c.creado_en)}
                    {c.cierra_en ? ` · cierra ${fechaCorta(`${c.cierra_en}T12:00:00`)}` : ""} · {mias.length} respuestas de {casas} casas ({mias.filter((r) => r.origen === "app").length} app · {mias.filter((r) => r.origen === "web").length} enlace/QR · {mias.filter((r) => r.origen === "impresa").length} impresas)
                  </p>
                </div>
                {c.abierto ? (
                  <form action={cerrarCuestionario.bind(null, c.id)}>
                    <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" mensaje="¿Cerrar esta encuesta? Ya no se podrá responder por la app, el enlace ni el QR.">
                      Cerrar
                    </BotonConfirmar>
                  </form>
                ) : (
                  <Etiqueta>Cerrada</Etiqueta>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line pt-3">
                <div className="bg-white p-1">
                  <QR valor={`${URL_SITIO}/encuesta/${c.token}`} tamano={96} />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  <p className="font-semibold">Enlace público (sin entrar a la app):</p>
                  <p className="break-all rounded bg-track p-2 font-mono text-xs">{`${URL_SITIO}/encuesta/${c.token}`}</p>
                  <div className="flex flex-wrap gap-2">
                    <a href={`/imprimir/encuesta/${c.id}`} target="_blank" className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                      Formato impreso con QR
                    </a>
                    <a href={`/admin/encuestas/${c.id}/capturar`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                      Capturar formato impreso
                    </a>
                    <a href={`/admin/encuestas/${c.id}/excel`} className="inline-flex min-h-11 items-center border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]">
                      Descargar Excel
                    </a>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-3 text-lg">Pregunta rápida</h2>
      <form action={crearEncuestaAdmin} className="mb-8 max-w-xl space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Pregunta
          <input name="pregunta" required maxLength={300} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Opciones (una por línea, de 2 a 6)
          <textarea name="opciones" rows={4} required className={`${campo} py-2`} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Publicando…">
          Publicar encuesta
        </BotonEnvio>
        <p className="text-xs text-mute">Los residentes la ven en Comunidad y votan una sola vez. Los resultados no muestran quién votó qué.</p>
      </form>

      <h2 className="mb-3 text-lg">Encuestas publicadas</h2>
      {!data?.length && <p className="text-mute">Aún no hay encuestas.</p>}
      <div className="grid max-w-3xl gap-4">
        {data?.map((e) => (
          <div key={e.id} className="border-2 border-navy bg-surface p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">{e.pregunta}</p>
                <p className="text-xs text-mute">{fechaCorta(e.creado_en)}</p>
              </div>
              {e.abierta ? (
                <form action={cerrarEncuestaAdmin.bind(null, e.id)}>
                  <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" mensaje="¿Cerrar esta encuesta? Los residentes ya no podrán votar.">
                    Cerrar
                  </BotonConfirmar>
                </form>
              ) : (
                <Etiqueta>Cerrada</Etiqueta>
              )}
            </div>
            <Resultados encuestaId={e.id} opciones={e.opciones as string[]} />
          </div>
        ))}
      </div>
    </>
  );
}
