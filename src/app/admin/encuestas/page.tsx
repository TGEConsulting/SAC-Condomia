import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Resultados } from "@/app/resultados";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { cerrarEncuestaAdmin, crearEncuestaAdmin } from "../encuestas-acciones";
import { cerrarCuestionario, publicarCuestionario } from "../cuestionarios-acciones";
import { TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { Aviso, botonPrimario, campo, Etiqueta, Titulo } from "../ui";

export default async function Encuestas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: cuestionarios }, { data: conteo }] = await Promise.all([
    supabase.from("cuestionarios").select("id, titulo, abierto, cierra_en, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase.from("cuestionario_respuestas").select("cuestionario_id, unidad").eq("condominio_id", condominioId),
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
          <p className="text-xs text-mute">38 preguntas en 11 secciones (prioridades de inversión, seguridad, agua, alberca, cuotas). Se responde en la app, una vez por residente, y se descarga en Excel.</p>
        </div>
        <label className="block text-sm font-semibold">
          Fecha de cierre (opcional)
          <input name="cierra_en" type="date" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Publicando…">
          Publicar encuesta
        </BotonEnvio>
      </form>
      <div className="mb-8 grid max-w-3xl gap-3">
        {cuestionarios?.map((c) => {
          const mias = (conteo ?? []).filter((r) => r.cuestionario_id === c.id);
          const casas = new Set(mias.map((r) => r.unidad).filter(Boolean)).size;
          return (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-navy bg-surface p-4">
              <div>
                <p className="font-extrabold">{c.titulo}</p>
                <p className="text-xs text-mute">
                  {fechaCorta(c.creado_en)}
                  {c.cierra_en ? ` · cierra ${fechaCorta(`${c.cierra_en}T12:00:00`)}` : ""} · {mias.length} respuestas de {casas} casas
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a href={`/admin/encuestas/${c.id}/excel`} className="inline-flex min-h-11 items-center border-2 border-navy bg-green px-3 text-sm font-extrabold text-[#132c4b]">
                  Descargar Excel
                </a>
                {c.abierto ? (
                  <form action={cerrarCuestionario.bind(null, c.id)}>
                    <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" mensaje="¿Cerrar esta encuesta? Los residentes ya no podrán responder.">
                      Cerrar
                    </BotonConfirmar>
                  </form>
                ) : (
                  <Etiqueta>Cerrada</Etiqueta>
                )}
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
