import Link from "next/link";
import { LimpiarBorradorCuestionario } from "@/app/cuestionario-control";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { fechaCorta, fechaHora, haceDias, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { Resultados } from "@/app/resultados";
import { cancelarApartado, confirmarLectura, reportarEntrega, solicitarCancelacion, solicitarReservacion, votar } from "../acciones";
import { CalendarioReservas } from "@/components/CalendarioReservas";
import { fechasReservadas } from "@/lib/reservas";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { ImagenAmpliable } from "@/components/ImagenAmpliable";
import { urlImagenComunicado } from "@/lib/fotos";
import { IncidenciasSeccion } from "../incidencias-seccion";
import { estadoReserva } from "../estados";
import { AreaConReglamento } from "./area-reglamento";

export const metadata = { title: "Comunidad · Residente" };

const ANCLA = "inline-flex min-h-11 touch-manipulation items-center rounded-lg border border-mute bg-surface px-3 text-sm font-extrabold active:bg-track";
const SALTO = "scroll-mt-[calc(6rem+env(safe-area-inset-top))]";

export default async function Comunidad({ searchParams }: { searchParams: Promise<{ reserva_ok?: string; reserva_error?: string; cuestionario_ok?: string; inc_ok?: string; inc_error?: string; error?: string }> }) {
  const { reserva_ok, reserva_error, cuestionario_ok, inc_ok, inc_error, error } = await searchParams;
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const on = (k: string) => moduloActivo(condominio.modulos, k);
  const { data: bloqueada } = unidad ? await supabase.rpc("reservas_bloqueadas", { p_condominio: condominioId, p_unidad: unidad }) : { data: false };
  const hoy = hoyISO();
  const [{ data: coms }, { data: leidos }, { data: reservas }, { data: encuestas }, { data: misVotos }, { data: areas }, { data: cuestionarios }, { data: misRespuestas }] = await Promise.all([
    supabase.from("comunicados").select("*").eq("condominio_id", condominioId).gte("creado_en", haceDias(30)).order("creado_en", { ascending: false }).limit(20),
    supabase.from("comunicado_lecturas").select("comunicado_id").eq("user_id", user.id),
    supabase.from("reservaciones").select("*").eq("residente_id", user.id).order("fecha", { ascending: false }).limit(10),
    supabase.from("encuestas").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(5),
    supabase.from("encuesta_votos").select("encuesta_id").eq("user_id", user.id),
    supabase.from("areas_reservables").select("nombre, cuota, reembolso, reglamento_id").eq("condominio_id", condominioId).order("nombre"),
    supabase.from("cuestionarios").select("id, titulo, cierra_en, estructura").eq("condominio_id", condominioId).eq("abierto", true).eq("visible", true).order("creado_en", { ascending: false }),
    supabase.from("cuestionario_respuestas").select("cuestionario_id").eq("user_id", user.id),
  ]);
  const ocupadas = on("reservaciones") ? await fechasReservadas(supabase, condominioId, hoy) : [];
  const idsCuota = (reservas ?? []).map((r) => r.cuota_id as string | null).filter((c): c is string => !!c);
  const { data: cuotasReserva } = idsCuota.length ? await supabase.from("cuotas").select("id, monto, recargo, monto_pagado, estado").in("id", idsCuota) : { data: [] };
  const cuotaDe = new Map((cuotasReserva ?? []).map((c) => [c.id as string, c]));
  const conCuota = (areas ?? []).some((a) => Number(a.cuota) > 0);
  // Reglamento de cada área: solo cuenta si el documento sigue publicado para residentes.
  const idsReglamento = [...new Set((areas ?? []).map((a) => a.reglamento_id as string | null).filter((r): r is string => !!r))];
  const { data: docsReglamento } = on("reservaciones") && idsReglamento.length ? await supabase.from("documentos").select("id, titulo, ruta").in("id", idsReglamento).eq("visible_residentes", true) : { data: [] };
  const reglamentoDe = new Map<string, { titulo: string; url: string | null; descarga: string | null }>();
  for (const d of docsReglamento ?? []) {
    const ruta = d.ruta as string;
    const archivo = `${(d.titulo as string).replace(/[\\/:*?"<>|]+/g, " ").trim() || "Reglamento"}.${ruta.split(".").pop()}`;
    const [{ data: ver }, { data: bajar }] = await Promise.all([
      supabase.storage.from("documentos").createSignedUrl(ruta, 3600),
      supabase.storage.from("documentos").createSignedUrl(ruta, 3600, { download: archivo }),
    ]);
    reglamentoDe.set(d.id as string, { titulo: d.titulo as string, url: ver?.signedUrl ?? null, descarga: bajar?.signedUrl ?? null });
  }
  const areasFormulario = (areas ?? []).map((a) => ({
    nombre: a.nombre as string,
    etiqueta: Number(a.cuota) > 0 ? `${a.nombre} · cuota ${mxn(Number(a.cuota))}` : (a.nombre as string),
    reglamento: a.reglamento_id ? (reglamentoDe.get(a.reglamento_id as string) ?? null) : null,
  }));
  const contestados = new Set(misRespuestas?.map((r) => r.cuestionario_id));
  const pendientes = (cuestionarios ?? []).filter((c) => !contestados.has(c.id) && (!c.cierra_en || c.cierra_en >= hoy));
  const ya = new Set(leidos?.map((l) => l.comunicado_id));
  const votadas = new Set(misVotos?.map((v) => v.encuesta_id));

  return (
    <>
      <h1 className="sr-only">Comunidad</h1>
      {/* La pantalla es larga: estos accesos llevan directo a cada sección. */}
      <nav aria-label="Secciones de esta pantalla" className="flex flex-wrap gap-2">
        {on("comunicados") && <a href="#comunicados" className={ANCLA}>Comunicados</a>}
        {on("encuestas") && !!encuestas?.length && <a href="#encuestas" className={ANCLA}>Encuestas</a>}
        {on("reservaciones") && <a href="#reservaciones" className={ANCLA}>Reservaciones</a>}
        {on("incidencias") && <a href="#incidencias" className={ANCLA}>Incidencias</a>}
      </nav>
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      {cuestionario_ok && (
        <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">
          <LimpiarBorradorCuestionario />
          ¡Gracias! Recibimos tus respuestas.
        </p>
      )}
      {(on("asambleas") || on("documentos")) && (
        <Tarjeta titulo="Asambleas y documentos">
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            {on("asambleas") && (
              <Link href="/residente/asambleas" className="inline-flex min-h-11 items-center underline">
                Asambleas y votaciones
              </Link>
            )}
            {on("documentos") && (
              <Link href="/residente/documentos" className="inline-flex min-h-11 items-center underline">
                Reglamento y documentos
              </Link>
            )}
          </div>
        </Tarjeta>
      )}

      {on("mercado") && (
        <Tarjeta titulo="Mercado vecinal">
          <p className="text-sm">Compra y vende entre vecinos dentro del condominio. El pago es directo entre ustedes.</p>
          <Link href="/residente/mercado" className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
            Ir al Mercado vecinal
          </Link>
          <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/residente/mercado/pedidos" className="inline-flex min-h-11 items-center underline">
              Mis pedidos
            </Link>
            <Link href="/residente/mercado/vender" className="inline-flex min-h-11 items-center underline">
              Vender
            </Link>
          </div>
        </Tarjeta>
      )}

      {(on("encuestas") ? pendientes : []).map((c) => (
        <Tarjeta key={c.id} titulo="Encuesta para residentes">
          <p className="font-extrabold">{c.titulo}</p>
          <p className="text-xs text-mute">Tiempo estimado: {(c.estructura as { minutos?: number } | null)?.minutos ?? 7} minutos{c.cierra_en ? ` · cierra el ${fechaCorta(`${c.cierra_en}T12:00:00`)}` : ""}</p>
          <Link href={`/residente/cuestionario/${c.id}`} className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
            Responder encuesta
          </Link>
        </Tarjeta>
      ))}
      {on("comunicados") && <h2 id="comunicados" className={`${SALTO} text-2xl`}>Comunicados</h2>}
      {!on("comunicados") ? null : coms?.length ? (
        coms.map((c, n) => {
          const porConfirmar = c.confirmar_lectura && !ya.has(c.id);
          const plegable = !!(c.cuerpo || c.imagen_ruta || c.confirmar_lectura);
          const encabezado = (
            <span className="block min-w-0">
              <span className="block font-extrabold [overflow-wrap:anywhere]">{c.titulo}</span>
              <span className="block text-xs font-normal text-mute">
                {fechaCorta(c.creado_en)}
                {porConfirmar ? " · Falta confirmar lectura" : ""}
              </span>
            </span>
          );
          return (
            <Tarjeta key={c.id}>
              {plegable ? (
                // Plegados para que la pantalla no crezca sin fin: abierto el más reciente y los que piden confirmar lectura.
                <details open={n === 0 || porConfirmar}>
                  <summary className="con-flecha flex min-h-11 cursor-pointer touch-manipulation items-center gap-2">{encabezado}</summary>
                  {c.cuerpo && <p className="mt-2 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{c.cuerpo}</p>}
                  {c.imagen_ruta && <ImagenAmpliable url={urlImagenComunicado(c.imagen_ruta)!} alt={c.titulo} className="mt-2" />}
                  {c.confirmar_lectura &&
                    (ya.has(c.id) ? (
                      <div className="mt-3">
                        <Etiqueta tono="verde">Lectura confirmada</Etiqueta>
                      </div>
                    ) : (
                      <form action={confirmarLectura.bind(null, c.id)}>
                        <BotonEnvio className="mt-3 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Confirmando…">
                          Confirmar lectura
                        </BotonEnvio>
                      </form>
                    ))}
                </details>
              ) : (
                encabezado
              )}
            </Tarjeta>
          );
        })
      ) : (
        <Tarjeta>
          <p className="text-mute">Aún no hay comunicados.</p>
        </Tarjeta>
      )}

      {on("encuestas") && !!encuestas?.length && <h2 id="encuestas" className={`${SALTO} pt-2 text-2xl`}>Encuestas</h2>}
      {(on("encuestas") ? encuestas : [])?.map((e) => (
        <Tarjeta key={e.id} titulo={e.pregunta}>
          {votadas.has(e.id) || !e.abierta ? (
            <Resultados encuestaId={e.id} opciones={e.opciones as string[]} />
          ) : (
            <ul className="space-y-2">
              {(e.opciones as string[]).map((o, i) => (
                <li key={o}>
                  <form action={votar.bind(null, e.id, i)}>
                    <BotonConfirmar mensaje={`¿Votar por «${o}»? No podrás cambiar tu voto.`} className="min-h-11 w-full border-2 border-navy bg-surface px-3 text-left font-semibold">{o}</BotonConfirmar>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      ))}

      {on("reservaciones") && (<>
      <h2 id="reservaciones" className={`${SALTO} pt-2 text-2xl`}>Reservaciones</h2>
      <CalendarioReservas reservas={ocupadas} hoy={hoy} />
      <Tarjeta titulo="Solicitar un área común">
        {reserva_ok && <p role="status" className="mb-3 rounded-lg bg-green-soft p-3 text-sm font-semibold">{reserva_ok === "apartado" ? "Tu apartado fue cancelado." : reserva_ok === "cancelacion" ? "Solicitud de cancelación enviada. Tu administrador la revisará." : reserva_ok === "entrega" ? "Entrega reportada. Tu administrador la revisará para autorizar tu reembolso." : conCuota ? "Tu fecha quedó apartada y se generó la cuota de reservación en tu estado de cuenta. En cuanto se registre tu pago, queda reservada." : "Tu fecha quedó apartada. Para que quede formalmente reservada, deposita la cuota correspondiente 5 días antes del evento."}</p>}
        {reserva_error && <p role="alert" className="mb-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{reserva_error}</p>}
        {bloqueada && <p role="alert" className="mb-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">Las reservaciones están bloqueadas mientras tu unidad tenga cuotas vencidas. Regulariza tu adeudo para reservar.</p>}
        <form action={solicitarReservacion} className="space-y-3">
          <fieldset disabled={!!bloqueada || !(areas ?? []).length} className="space-y-3 disabled:opacity-50">
          <AreaConReglamento areas={areasFormulario} claseCampo={campo} />
          <label className="block text-sm font-semibold">
            Fecha <span aria-hidden>*</span>
            <input name="fecha" type="date" min={hoy} required className={campo} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              De las (opcional)
              <input name="horario_de" type="time" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              A las (opcional)
              <input name="horario_a" type="time" className={campo} />
            </label>
          </div>
          {(areas ?? []).length === 0 && <p className="text-xs font-semibold text-red">Tu administrador aún no configura los lugares que se pueden reservar.</p>}
          {conCuota ? (
            <ul className="space-y-1 text-xs text-mute">
              <li>Al apartar se genera sola la cuota de reservación en tu estado de cuenta. Págala a más tardar 5 días antes del evento: al registrarse tu pago, la fecha queda reservada.</li>
              {(areas ?? []).filter((a) => Number(a.reembolso) > 0).map((a) => (
                <li key={a.nombre}>{a.nombre}: de {mxn(Number(a.cuota))} se te reembolsan {mxn(Number(a.reembolso))} cuando entregas el área y tu administrador lo confirma.</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-mute">La fecha queda apartada. Se reserva formalmente al depositar la cuota correspondiente 5 días antes del evento y confirmarlo tu administrador.</p>
          )}
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Apartar fecha</BotonEnvio>
          </fieldset>
        </form>
      </Tarjeta>
      {!reservas?.length && <p className="text-sm text-mute">Aún no tienes reservaciones.</p>}
      {reservas?.map((r) => (
        <Tarjeta key={r.id}>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
              {r.area} · {fechaCorta(`${r.fecha}T12:00:00`)}
            </span>
            <Etiqueta tono={estadoReserva(r.estado).tono}>{estadoReserva(r.estado).texto}</Etiqueta>
          </div>
          {r.reglamento_firmado_en && <p className="mt-1 text-xs text-mute">Firmaste de enterado «{r.reglamento_titulo}» el {fechaHora(r.reglamento_firmado_en)}.</p>}
          {r.estado === "solicitada" && r.fecha >= hoy && (() => {
            const c = r.cuota_id ? cuotaDe.get(r.cuota_id) : null;
            const limite = fechaCorta(new Date(Date.parse(`${r.fecha}T12:00:00Z`) - 5 * 86400000).toISOString());
            if (!c) return <p className="mt-2 text-sm font-semibold">Para reservar formalmente, deposita la cuota correspondiente a más tardar el {limite}.</p>;
            const saldo = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
            return (
              <div className="mt-2 space-y-2 text-sm">
                <p className="font-semibold">
                  Cuota de reservación: {mxn(Number(c.monto))}{Number(c.monto_pagado) > 0 ? ` · te faltan ${mxn(saldo)}` : ""}. Págala a más tardar el {limite}; al registrarse tu pago queda reservada.
                </p>
                {Number(r.reembolso) > 0 && <p className="text-mute">Se te reembolsan {mxn(Number(r.reembolso))} al entregar el área.</p>}
                <Link href="/residente/perfil" className="flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">Ver y pagar la cuota</Link>
              </div>
            );
          })()}
          {(r.reembolso_estado || (r.estado === "aprobada" && Number(r.reembolso) > 0 && r.fecha <= hoy)) && (
            r.reembolso_estado === "autorizado" ? (
              <p className="mt-2 rounded-lg bg-green-soft p-3 text-sm font-semibold">
                {r.reembolso_devuelto_en
                  ? `Reembolso devuelto: ${mxn(Number(r.reembolso_devuelto))} el ${fechaCorta(r.reembolso_devuelto_en)}.`
                  : `Reembolso autorizado: ${mxn(Number(r.reembolso_autorizado))} quedaron como saldo a favor de tu unidad hasta que tu administrador te los devuelva.`}
                {r.reembolso_motivo && <span className="mt-1 block font-normal">{r.reembolso_motivo}</span>}
              </p>
            ) : r.reembolso_estado === "retenido" ? (
              <p className="mt-2 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
                Reembolso retenido{r.reembolso_motivo ? `: ${r.reembolso_motivo}` : "."}
              </p>
            ) : r.entrega_reportada_en ? (
              <p className="mt-2 text-sm font-semibold text-mute">Entrega reportada el {fechaCorta(r.entrega_reportada_en)}. Tu administrador la revisará para autorizar el reembolso de {mxn(Number(r.reembolso))}.</p>
            ) : (
              <form action={reportarEntrega.bind(null, r.id)} className="mt-2 space-y-2">
                <p className="text-sm">Cuando entregues el área, repórtalo aquí para que se revise y se autorice tu reembolso de {mxn(Number(r.reembolso))}.</p>
                <label className="block text-sm font-semibold">
                  Comentario (opcional)
                  <input name="nota" maxLength={300} placeholder="Ej. Entregué limpio y con llaves a vigilancia" className={campo} />
                </label>
                <BotonConfirmar mensaje={`¿Confirmas que ya entregaste ${r.area}?`} className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija">
                  Ya entregué el área
                </BotonConfirmar>
              </form>
            )
          )}
          {(r.estado === "solicitada" || r.estado === "aprobada") &&
            r.fecha >= hoy &&
            (r.estado === "solicitada" ? (
              <form action={cancelarApartado.bind(null, r.id)} className="mt-2">
                <BotonConfirmar mensaje={`¿Cancelar tu apartado de ${r.area} del ${fechaCorta(`${r.fecha}T12:00:00`)}?`} className="min-h-11 w-full border-2 border-red bg-surface font-extrabold text-red">
                  Cancelar apartado
                </BotonConfirmar>
              </form>
            ) : r.cancelacion_solicitada_en ? (
              <p className="mt-2 text-sm font-semibold text-mute">Cancelación solicitada. Pendiente de tu administrador.</p>
            ) : (
              <details className="mt-2">
                <summary className="con-flecha flex min-h-11 cursor-pointer touch-manipulation items-center text-sm font-semibold"><span className="underline">Solicitar cancelación</span></summary>
                <form action={solicitarCancelacion.bind(null, r.id)} className="space-y-2">
                  <label className="block text-sm font-semibold">
                    Motivo (opcional)
                    <input name="motivo" maxLength={300} className={campo} />
                  </label>
                  <BotonEnvio className="min-h-11 w-full rounded-lg border border-mute bg-surface font-extrabold" pendiente="Enviando…">Enviar solicitud de cancelación</BotonEnvio>
                </form>
              </details>
            ))}
        </Tarjeta>
      ))}
      </>)}

      {on("incidencias") && <IncidenciasSeccion supabase={supabase} user={user} condominioId={condominioId} ok={inc_ok} error={inc_error} />}
    </>
  );
}
