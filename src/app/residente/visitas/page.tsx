import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { fechaCorta, fechaHora, haceDias, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { avisarPaquete, cancelarVisita } from "../acciones";
import { FormularioVisita } from "./formulario-visita";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { PaseQR } from "./pase";
import { CompartirPase } from "./compartir";
import { Miniatura } from "@/app/miniatura";
import { urlsFirmadas } from "@/lib/fotos";
import { AvisoBloqueo, cargarBloqueo, estaBloqueada } from "../bloqueo";
import { Actualizar } from "@/app/actualizar";
import { estadoPaquete } from "../estados";
import { Renglon, Renglones } from "@/app/renglon";
import { cierreEntrega } from "@/lib/entregas";
import { PorConfirmar, RespuestaEntrega } from "../por-confirmar";

export const metadata = { title: "Visitas y paquetes · Residente" };

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };

type Periodo = { fecha: string; fecha_hasta: string | null; estado: string };
const periodo = (v: Periodo) => (v.fecha_hasta ? `del ${fechaCorta(`${v.fecha}T12:00:00`)} al ${fechaCorta(`${v.fecha_hasta}T12:00:00`)}` : fechaCorta(`${v.fecha}T12:00:00`));
/** Un pase recurrente deja de servir al pasar su último día. */
const vencido = (v: Periodo, hoy: string) => v.estado === "pendiente" && !!v.fecha_hasta && v.fecha_hasta < hoy;

const ESTADO_VISITA: Record<string, string> = { pendiente: "Pendiente", ingreso: "Ya ingresó", vencida: "Vencida", cancelada: "Cancelada" };
/** Texto del estado de un pase, con la misma forma en toda la pantalla. */
const textoVisita = (v: Periodo & { salida_en?: string | null }, hoy: string) =>
  v.estado === "ingreso" ? (v.salida_en ? "Se retiró" : "Ya ingresó") : vencido(v, hoy) ? "Vencido" : v.estado === "pendiente" && v.fecha_hasta ? "Recurrente" : (ESTADO_VISITA[v.estado] ?? v.estado);
const ANCLA = "inline-flex min-h-11 touch-manipulation items-center rounded-lg border border-mute bg-surface px-3 text-sm font-extrabold active:bg-track";

export default async function Visitas({ searchParams }: { searchParams: Promise<{ bloqueo?: string; paquete_error?: string; respuesta_error?: string }> }) {
  const { bloqueo: mensajeBloqueo, paquete_error, respuesta_error } = await searchParams;
  const { supabase, user, unidad, condominioId, condominio } = await contextoRol(["residente"]);
  const bloqueo = await cargarBloqueo(supabase, condominioId, unidad);
  const hoy = hoyISO();
  const [{ data: visitas }, { data: paquetes }, { data: dentro }, { data: abiertas }] = await Promise.all([
    // A los 7 días dejan de verse las visitas pasadas y los paquetes ya entregados (se conservan para la administración según la retención).
    supabase.from("visitas").select("*").eq("residente_id", user.id).or(`creado_en.gte.${haceDias(7)},fecha.gte.${hoy},fecha_hasta.gte.${hoy}`).order("fecha", { ascending: false }).limit(20),
    supabase.from("paquetes").select("*").or(`residente_id.eq.${user.id},unidad.eq.${unidad ?? "-"}`).or(`creado_en.gte.${haceDias(7)},estado.in.(esperado,recibido)`).order("creado_en", { ascending: false }).limit(10),
    supabase.rpc("visitas_por_confirmar_salida", { p_condominio: condominioId }),
    // Las que se le preguntan a la casa: las que registró la caseta y las que esperaba para un día que ya pasó.
    supabase
      .from("paquetes")
      .select("id, mensajeria, estado, llegada_en, fecha_estimada, creado_en")
      .eq("condominio_id", condominioId)
      .eq("unidad", unidad ?? "-")
      .or(`and(estado.eq.recibido,sin_recibir_en.is.null),and(estado.eq.esperado,fecha_estimada.lt.${hoy},or(sin_recibir_en.is.null,sin_recibir_en.lt.${haceDias(3)})),and(estado.eq.esperado,fecha_estimada.is.null,creado_en.lt.${haceDias(1)},or(sin_recibir_en.is.null,sin_recibir_en.lt.${haceDias(3)}))`)
      .order("creado_en", { ascending: false })
      .limit(10),
  ]);

  const proxima = (visitas ?? []).filter((v) => v.estado === "pendiente" && !vencido(v, hoy)).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];

  const fotos = await urlsFirmadas(supabase, (paquetes ?? []).map((p) => p.foto_url));

  return (
    <>
      <h1 className="sr-only">Visitas y paquetes</h1>
      {/* Mientras haya un pase pendiente, la pantalla se actualiza sola para retirar el QR cuando la visita ingresa. */}
      {visitas?.some((v) => v.estado === "pendiente") && <Actualizar />}
      <nav aria-label="Secciones de esta pantalla" className="flex flex-wrap gap-2">
        {!!(dentro?.length || abiertas?.length) && <a href="#por-confirmar" className={ANCLA}>Por confirmar</a>}
        <a href="#visitas" className={ANCLA}>Visitas</a>
        <a href="#paquetes" className={ANCLA}>Entregas</a>
      </nav>
      <PorConfirmar visitas={dentro ?? []} entregas={abiertas ?? []} error={respuesta_error} />
      <span id="visitas" className="block scroll-mt-[calc(6rem+env(safe-area-inset-top))]" />
      <AvisoBloqueo b={bloqueo} interfon={moduloActivo(condominio.modulos, "interfon")} />
      {mensajeBloqueo && !estaBloqueada(bloqueo) && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{mensajeBloqueo}</p>}
      {!estaBloqueada(bloqueo) && (
      <Tarjeta titulo="Avisar una visita">
        <FormularioVisita hoy={hoy} />
      </Tarjeta>
      )}

      {!visitas?.length && <p className="text-sm text-mute">Aún no has avisado visitas.</p>}
      {!!visitas?.length && (
        <Renglones>
          {visitas.map((v) => {
            const vigente = v.estado === "pendiente" && !vencido(v, hoy);
            return (
              <Renglon
                key={v.id}
                // El pase más próximo llega abierto: su QR es lo que se busca al entrar.
                abierto={v.id === proxima?.id}
                titulo={v.visitante}
                detalle={`${periodo(v)}${v.horario ? ` · ${v.horario}` : ""}`}
                estado={<Etiqueta tono={vencido(v, hoy) ? "gris" : TONO[v.estado]}>{textoVisita(v, hoy)}</Etiqueta>}
              >
                {vigente ? (
                  <div className="space-y-3">
                    <PaseQR codigo={v.codigo} recurrente={!!v.fecha_hasta} />
                    <CompartirPase codigo={v.codigo} visitante={v.visitante} fecha={periodo(v)} />
                    <form action={cancelarVisita.bind(null, v.id)}>
                      <BotonConfirmar mensaje={`¿Cancelar el pase de ${v.visitante}? El QR dejará de funcionar.`} className="min-h-11 w-full border-2 border-red bg-surface text-sm font-extrabold text-red">Cancelar pase</BotonConfirmar>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {v.ingreso_en && <p>Ingresó el {fechaHora(v.ingreso_en)}.</p>}
                    {v.salida_en && <p>{v.salida_automatica ? `${v.cierre_comentario ?? "No se registró su salida"}.` : `Se retiró el ${fechaHora(v.salida_en)}.`}</p>}
                    {v.vehiculo && <p>Vehículo: {v.vehiculo}</p>}
                    {!v.ingreso_en && <p className="text-mute">{v.estado === "cancelada" ? "Cancelaste este pase; su QR ya no funciona." : "Este pase ya no sirve para entrar."}</p>}
                  </div>
                )}
              </Renglon>
            );
          })}
        </Renglones>
      )}

      <span id="paquetes" className="block scroll-mt-[calc(6rem+env(safe-area-inset-top))]" />
      {!estaBloqueada(bloqueo) && (
      <Tarjeta titulo="Avisar una entrega">
        {paquete_error && <p role="alert" className="mb-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{paquete_error}</p>}
        <p className="mb-3 text-sm text-mute">Paquetería, comida a domicilio o una compañía de servicios (Telmex, CFE, gas, agua, internet…).</p>
        <form action={avisarPaquete} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Empresa
              <input name="mensajeria" placeholder="DHL, Uber Eats, Telmex, CFE…" maxLength={60} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Guía (si aplica)
              <input name="guia" maxLength={60} autoComplete="off" autoCapitalize="characters" className={campo} />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Fecha estimada
            <input name="fecha_estimada" type="date" min={hoy} className={campo} />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">¿Cómo lo recibes?</legend>
            {[
              ["puerta", "Autorizo acceso y entrega en la puerta de mi casa"],
              ["vigilancia", "Atenderé al repartidor en vigilancia (vigilancia no recibe la entrega)"],
              ["llamar", "Llamar cuando llegue. Si no contestas, no se recibe"],
            ].map(([v, t], i) => (
              <label key={v} className="flex min-h-11 items-start gap-3 rounded-lg border border-mute bg-surface p-2 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
                <input type="radio" name="modo" value={v} defaultChecked={i === 0} className="mt-1 size-4 shrink-0 accent-green" />
                {t}
              </label>
            ))}
          </fieldset>
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar aviso</BotonEnvio>
        </form>
      </Tarjeta>
      )}

      {!paquetes?.length && <p className="text-sm text-mute">Aún no tienes entregas registradas.</p>}
      {!!paquetes?.length && (
        <Renglones>
          {paquetes.map((p) => (
            <Renglon
              key={p.id}
              titulo={p.mensajeria ?? "Entrega"}
              detalle={p.llegada_en ? `Llegó el ${fechaHora(p.llegada_en)}` : p.fecha_estimada ? `Se espera el ${fechaCorta(`${p.fecha_estimada}T12:00:00`)}` : `Avisada el ${fechaCorta(p.creado_en)}`}
              estado={<Etiqueta tono={(cierreEntrega(p) ?? estadoPaquete(p.estado)).tono}>{(cierreEntrega(p) ?? estadoPaquete(p.estado)).texto}</Etiqueta>}
            >
              <p>Guía: {p.guia ? <span className="font-mono [overflow-wrap:anywhere]">{p.guia}</span> : "sin guía"}</p>
              {p.cierre_comentario && <p className="text-mute">{p.cierre_comentario}.</p>}
              {p.estado === "recibido" && p.sin_recibir_en && <p className="text-mute">Dijiste que no la tienes; la administración ya lo sabe.</p>}
              {p.estado === "recibido" && p.sin_recibir_en && <RespuestaEntrega entrega={p} volver="/residente/visitas" />}
              <Miniatura url={fotos.get(p.foto_url ?? "")} alt="Foto de tu entrega a su llegada" />
            </Renglon>
          ))}
        </Renglones>
      )}
    </>
  );
}
