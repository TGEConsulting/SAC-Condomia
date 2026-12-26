import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, hoyISO } from "@/lib/fechas";
import { urlImagenComunicado } from "@/lib/fotos";
import { FotoInput } from "@/app/foto-input";
import { ImagenAmpliable } from "@/components/ImagenAmpliable";
import { cancelarComunicadoProgramado, enviarComunicadoPorCorreo, publicarComunicado } from "../acciones";
import { Aviso, botonPrimario, campo, Etiqueta, Titulo } from "../ui";
import { BotonConfirmar } from "../componentes";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Comunicados · Administración" };

export default async function Comunicados({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const manana = new Date(Date.parse(`${hoyISO()}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const { data: todos } = await supabase
    .from("comunicados")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false });
  // Arriba los programados, del envío más próximo al más lejano; debajo los publicados, del más reciente al más antiguo.
  const programados = (todos ?? []).filter((c) => c.programado_para).sort((x, y) => String(x.programado_para).localeCompare(String(y.programado_para)));
  const data = [...programados, ...(todos ?? []).filter((c) => !c.programado_para)];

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
      <Aviso ok={ok} error={error} />
      <div className="grid max-w-3xl gap-6">
        <details className="self-start border-2 border-navy bg-surface" open={!data?.length}>
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
            <h2 className="text-lg">Nuevo comunicado</h2>
          </summary>
        <form key={data?.length ?? 0} action={publicarComunicado} className="space-y-4 border-t border-line p-4">
          <label className="block">
            <span className="text-sm font-semibold">Título</span>
            <input name="titulo" required className={campo} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Mensaje</span>
            <textarea name="cuerpo" rows={5} className={`${campo} py-2`} />
          </label>
          <FotoInput name="imagen" condominioId={condominioId} carpeta="comunicados" bucket="comunicados" camara={false} etiqueta="Imagen (opcional, se verá en la app y en el correo)" />
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" name="confirmar" className="size-5 accent-green" />
            Solicitar confirmación de lectura
          </label>
          <fieldset className="space-y-2 border border-line p-3">
            <legend className="px-1 text-sm font-semibold">Programar envío (opcional)</legend>
            <label className="block">
              <span className="text-sm">Fecha de envío. Sale a las 9:00 a. m. de ese día; déjala vacía para publicar ahora.</span>
              <input type="date" name="programar" min={manana} className={campo} />
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="programar_correo" defaultChecked className="size-5 accent-green" />
              Ese día enviarlo también por correo a todos
            </label>
          </fieldset>
          <BotonConfirmar className={botonPrimario} mensaje="¿Guardar el comunicado? Sin fecha, los residentes lo verán de inmediato en la app; con fecha, se enviará ese día a las 9:00 a. m.">Publicar o programar</BotonConfirmar>
        </form>
        </details>

        <Renglones>
          {data?.length ? (
            data.map((c) => (
              <Renglon
                key={c.id}
                titulo={c.titulo}
                detalle={c.programado_para ? `Sale el ${fechaHora(c.programado_para)}` : fechaCorta(c.creado_en)}
                estado={
                  c.programado_para ? <Etiqueta tono="azul">Programado</Etiqueta>
                  : c.confirmar_lectura ? <span className="text-sm font-semibold text-mute">{(lecturas ?? []).filter((l) => l.comunicado_id === c.id).length} de {ids.length} leído</span>
                  : c.correo_enviado_en ? <Etiqueta tono="verde">Por correo</Etiqueta>
                  : undefined
                }
              >
                {c.cuerpo && <p className="mt-1 whitespace-pre-line text-sm">{c.cuerpo}</p>}
                {c.imagen_ruta && <ImagenAmpliable url={urlImagenComunicado(c.imagen_ruta)!} alt={c.titulo} className="mt-2" />}
                {c.programado_para ? (
                <div className="mt-2">
                  <Etiqueta tono="azul">Programado: {fechaHora(c.programado_para)} · app{c.programado_correo ? " y correo" : ""}</Etiqueta>
                  <p className="mt-1 text-sm text-mute">Solo lo ve la administración hasta su fecha de envío.</p>
                  <form action={cancelarComunicadoProgramado.bind(null, c.id)}>
                    <BotonConfirmar className="min-h-11 text-left text-sm font-semibold text-red underline" mensaje={`¿Cancelar el envío de «${c.titulo}»? El comunicado se borrará.`}>Cancelar envío programado</BotonConfirmar>
                  </form>
                </div>
                ) : (
                <div className="mt-2">
                  {c.correo_enviado_en && <Etiqueta tono="verde">Enviado por correo el {fechaCorta(c.correo_enviado_en)}</Etiqueta>}
                  <form action={enviarComunicadoPorCorreo.bind(null, c.id)} className={c.correo_enviado_en ? "mt-2" : ""}>
                    <BotonConfirmar className="min-h-11 text-left text-sm font-semibold underline" mensaje={`¿Enviar «${c.titulo}» por correo a todos los usuarios?`}>{c.correo_enviado_en ? "Reenviar por correo (espera 1 minuto entre envíos)" : "Enviar por correo a todos los usuarios"}</BotonConfirmar>
                  </form>
                </div>
                )}
                {c.confirmar_lectura && (() => {
                  const leyeron = (lecturas ?? []).filter((l) => l.comunicado_id === c.id);
                  const quienes = new Set(leyeron.map((l) => l.user_id));
                  const faltan = ids.filter((u) => !quienes.has(u));
                  return (
                    <details className="mt-2">
                      <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                        <span>
                          <Etiqueta tono="azul">
                            Confirmaron {leyeron.length} de {ids.length} residentes
                          </Etiqueta>
                        </span>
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
              </Renglon>
            ))
          ) : (
            <li className="p-4 text-mute">Aún no hay comunicados.</li>
          )}
        </Renglones>
      </div>
    </>
  );
}
