import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Resultados } from "@/app/resultados";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { cerrarEncuestaAdmin, crearEncuestaAdmin } from "../encuestas-acciones";
import { cambiarCierre, cerrarCuestionario, crearBorrador, eliminarBorrador, publicarBorrador } from "../cuestionarios-acciones";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { preguntasDe } from "@/lib/cuestionarios";
import { URL_SITIO } from "@/lib/envio";
import { QR } from "../qr";
import { InterruptorEnlace, InterruptorVisible } from "../interruptor-visible";
import { Aviso, botonPrimario, campo, Etiqueta, Titulo } from "../ui";

export const metadata = { title: "Encuestas · Administración" };

export default async function Encuestas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: cuestionarios }, { data: conteo }] = await Promise.all([
    supabase.from("cuestionarios").select("id, titulo, abierto, visible, enlace_activo, cierra_en, creado_en, token, borrador").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase.from("cuestionario_respuestas").select("cuestionario_id, unidad, origen").eq("condominio_id", condominioId),
  ]);
  const { data } = await supabase.from("encuestas").select("id, pregunta, opciones, abierta, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(30);

  return (
    <>
      <Titulo>Encuestas</Titulo>
      <Aviso ok={ok} error={error} />

      <h2 className="mb-3 text-lg">Encuestas completas a residentes</h2>
      <form action={crearBorrador} className="mb-4 flex max-w-xl flex-wrap items-end gap-3 border-2 border-navy bg-surface p-4">
        <label className="block min-w-60 flex-1 text-sm font-semibold">
          Crear una nueva encuesta
          <select name="origen" className={campo} defaultValue="bosque">
            <option value="bosque">Plantilla: {TITULO_BOSQUE} ({preguntasDe(ESTRUCTURA_BOSQUE).filter((p) => !p.sinNumero).length} preguntas, una sección por proyecto)</option>
            <option value="blanco">En blanco</option>
            {cuestionarios?.filter((c) => !c.borrador).map((c) => (
              <option key={c.id} value={`copia:${c.id}`}>
                Copiar: {c.titulo}
              </option>
            ))}
          </select>
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Creando…">
          Crear borrador
        </BotonEnvio>
        <p className="w-full text-xs text-mute">El borrador se edita (secciones, preguntas, opciones, escalas), se revisa en vista previa y formato impreso, y se publica cuando esté listo. Se responde en la app, por enlace público o QR, o en papel, y se descarga en Excel.</p>
      </form>
      <div className="mb-8 grid max-w-3xl gap-3">
        {cuestionarios?.map((c) => {
          const mias = (conteo ?? []).filter((r) => r.cuestionario_id === c.id);
          const casas = new Set(mias.map((r) => r.unidad).filter(Boolean)).size;
          const enlace = `${URL_SITIO}/encuesta/${c.token}`;
          const lnk = "inline-flex min-h-11 items-center justify-center border-2 border-navy px-3 py-1 text-center text-sm font-extrabold";
          if (c.borrador)
            return (
              <div key={c.id} className="border-2 border-dashed border-navy bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-extrabold">{c.titulo}</p>
                    <p className="text-xs text-mute">Borrador · creado {fechaCorta(c.creado_en)} · aún no lo ven los residentes</p>
                  </div>
                  <Etiqueta tono="ambar">Borrador</Etiqueta>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                  <a href={`/admin/encuestas/${c.id}/editar`} className={`${lnk} bg-green text-tinta-fija`}>
                    Editar
                  </a>
                  <a href={`/admin/encuestas/${c.id}/vista-previa`} className={lnk}>
                    Vista previa
                  </a>
                  <a href={`/imprimir/encuesta/${c.id}`} target="_blank" className={lnk}>
                    Formato impreso
                  </a>
                  <form action={eliminarBorrador.bind(null, c.id)}>
                    <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" mensaje="¿Eliminar este borrador?">
                      Eliminar
                    </BotonConfirmar>
                  </form>
                </div>
                <form action={publicarBorrador.bind(null, c.id)} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
                  <label className="block text-sm font-semibold">
                    Fecha de cierre (opcional)
                    <input name="cierra_en" type="date" defaultValue={c.cierra_en ?? ""} className={campo} />
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input name="visible" type="checkbox" defaultChecked className="size-5 accent-green" />
                    Visible en la app y avisar
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input name="enlace" type="checkbox" defaultChecked className="size-5 accent-green" />
                    Enlace y QR activos
                  </label>
                  <BotonConfirmar className={botonPrimario} mensaje="¿Publicar la encuesta? Ya no se podrá editar. Si «Visible en la app y avisar» está marcada, la verán de inmediato y se les avisará.">
                    Publicar encuesta
                  </BotonConfirmar>
                </form>
              </div>
            );
          return (
            <div key={c.id} className="border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-extrabold">{c.titulo}</p>
                  <p className="text-xs text-mute">
                    {fechaCorta(c.creado_en)}
                    {c.abierto && !c.visible ? " · NO visible en la app" : ""}{c.abierto && !c.enlace_activo ? " · enlace inactivo" : ""}{c.cierra_en ? ` · cierra ${fechaCorta(`${c.cierra_en}T12:00:00`)}` : ""} · {mias.length} respuestas de {casas} casas ({mias.filter((r) => r.origen === "app").length} app · {mias.filter((r) => r.origen === "web").length} enlace/QR · {mias.filter((r) => r.origen === "impresa").length} impresas)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.abierto && <InterruptorVisible id={c.id} visible={c.visible} />}
                  {c.abierto && <InterruptorEnlace id={c.id} activo={c.enlace_activo} />}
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
              </div>
              {c.abierto && (
                <form action={cambiarCierre.bind(null, c.id)} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
                  <label className="block text-sm font-semibold">
                    Fecha de cierre (último día para responder)
                    <input name="cierra_en" type="date" defaultValue={c.cierra_en ?? ""} className={campo} />
                  </label>
                  <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-3 text-sm font-extrabold" pendiente="Guardando…">
                    Guardar fecha
                  </BotonEnvio>
                  <p className="w-full text-xs text-mute">Déjala vacía para quitar la fecha. Pasado ese día la encuesta deja de aceptar respuestas en la app, el enlace y el QR.</p>
                </form>
              )}
              <div className="mt-3 flex flex-col gap-4 border-t border-line pt-3 sm:flex-row sm:items-center">
                <div className="self-start bg-white p-1">
                  <QR valor={enlace} tamano={96} />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  <p className="font-semibold">Enlace público (sin entrar a la app):</p>
                  <p className="break-all rounded bg-track p-2 font-mono text-xs">{enlace}</p>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <a href={`/imprimir/encuesta/${c.id}`} target="_blank" className={lnk}>
                      Formato impreso con QR
                    </a>
                    <a href={`/admin/encuestas/${c.id}/capturar`} className={lnk}>
                      Capturar formato impreso
                    </a>
                    <a href={`/admin/encuestas/${c.id}/vista-previa`} className={lnk}>
                      Ver encuesta
                    </a>
                    <a href={`/admin/encuestas/${c.id}/excel`} className={`${lnk} bg-green text-tinta-fija`}>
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
      <details className="mb-8 max-w-xl border-2 border-navy bg-surface" open={!data?.length}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
          <span>Nueva pregunta rápida</span>
        </summary>
      <form action={crearEncuestaAdmin} className="space-y-3 border-t border-line p-4">
        <label className="block text-sm font-semibold">
          Pregunta
          <input name="pregunta" required maxLength={300} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Opciones (una por línea, de 2 a 6)
          <textarea name="opciones" rows={4} required className={`${campo} py-2`} />
        </label>
        <BotonConfirmar className={botonPrimario} mensaje="¿Publicar la pregunta? Los residentes la verán de inmediato en Comunidad.">
          Publicar encuesta
        </BotonConfirmar>
        <p className="text-xs text-mute">Los residentes la ven en Comunidad y votan una sola vez. Los resultados no muestran quién votó qué.</p>
      </form>
      </details>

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
