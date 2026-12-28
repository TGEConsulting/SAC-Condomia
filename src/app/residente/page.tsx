import { Enlace as Link } from "@/app/enlace";
import { conVenceEfectivo } from "@/lib/cuotas";
import { UserRound, Package, CalendarDays, TriangleAlert, HandCoins, ChevronRight, ChartColumn, BellRing } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { vozActiva } from "@/lib/voz";
import { llamadaPorDevolver } from "@/app/interfon/datos";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { RespuestaEntrega } from "./por-confirmar";
import { DatosDePago } from "./datos-pago";
import { BotonPagar } from "./boton-pagar";
import { Tarjeta } from "./tarjeta";
import { AvisoBloqueo, cargarBloqueo, estaBloqueada } from "./bloqueo";
import { estadoReserva, mayuscula } from "./estados";

export const metadata = { title: "Inicio · Residente" };

const BOTONES = [
  { href: "/residente/visitas", etiqueta: "Visitas", icono: UserRound, modulo: "visitas" },
  { href: "/residente/visitas#paquetes", etiqueta: "Entregas", icono: Package, modulo: "paqueteria" },
  { href: "/residente/comunidad#reservaciones", etiqueta: "Reservaciones", icono: CalendarDays, modulo: "reservaciones" },
  { href: "/residente/comunidad#incidencias", etiqueta: "Incidencias", icono: TriangleAlert, modulo: "incidencias" },
];

const FOCO = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
const PRESION = "touch-manipulation transition-[translate,box-shadow] duration-100 active:translate-x-1 active:translate-y-1 active:shadow-[2px_2px_0_var(--navy)] motion-reduce:transition-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
/** Enlace de texto dentro de una tarjeta, con alto suficiente para tocarlo. */
const ENLACE = "mt-1 inline-flex min-h-11 touch-manipulation items-center text-sm font-semibold underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Inicio({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user, condominioId, unidad, condominio, comite } = await contextoRol(["residente"]);
  const on = (k: string) => moduloActivo(condominio.modulos, k);
  const hoy = hoyISO();

  const { data: favorData } = await supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", unidad ?? "-");
  const aFavor = (favorData ?? []).reduce((s, x) => s + Number(x.monto) - Number(x.aplicado), 0);

  const [aviso, paquete, cuota, reserva, incidencia, contacto, avisoPriv, firmaPriv] = await Promise.all([
    supabase.from("comunicados").select("titulo, creado_en").eq("condominio_id", condominioId).is("programado_para", null).gte("creado_en", haceDias(30)).order("creado_en", { ascending: false }).limit(1),
    supabase.from("paquetes").select("id, mensajeria, estado, modo, sin_recibir_en").or(`residente_id.eq.${user.id},unidad.eq.${unidad ?? "-"}`).in("estado", ["esperado", "recibido"]).order("creado_en", { ascending: false }).limit(1),
    supabase.from("cuotas").select("id, concepto, monto, recargo, monto_pagado, vence, estado, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", unidad ?? "").not("estado", "in", "(pagada,cancelada)").order("vence").limit(1),
    supabase.from("reservaciones").select("area, fecha, estado").eq("residente_id", user.id).eq("mesa_directiva", false).gte("fecha", hoy).order("fecha").limit(1),
    supabase.from("incidencias").select("categoria, estado").eq("reportada_por", user.id).not("estado", "in", "(resuelta,cerrada)").order("creado_en", { ascending: false }).limit(1),
    unidad ? supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : Promise.resolve({ data: null }),
    supabase.from("avisos_condominio").select("id").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle(),
    supabase.from("firmas_aviso").select("aviso_id").eq("user_id", user.id).eq("unidad", unidad ?? "-"),
  ]);
  const propietario = ((contacto.data ?? []) as { tipo: string }[])[0]?.tipo === "propietario";
  const avisoPorFirmar = !!unidad && propietario && !!avisoPriv.data && !(firmaPriv.data ?? []).some((f) => f.aviso_id === avisoPriv.data!.id);
  const bloqueo = await cargarBloqueo(supabase, condominioId, unidad);
  const { count: mensajesCaseta } = on("interfon") && unidad
    ? await supabase.from("interfon_mensajes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("unidad", unidad).eq("de", "caseta").is("leido_en", null)
    : { count: 0 };
  // Hasta 30 minutos después de una llamada que nadie contestó, que la caseta canceló, o a la que dijeron que no, la casa puede llamar a la caseta.
  const porDevolver = on("interfon") && unidad && vozActiva(condominio.modulos) && !estaBloqueada(bloqueo) ? await llamadaPorDevolver(supabase, condominioId, unidad) : null;
  const faltanDatos = !!unidad && !((contacto.data ?? []) as { confirmado: boolean }[])[0]?.confirmado;

  const a = aviso.data?.[0];
  const p = paquete.data?.[0];
  const c = conVenceEfectivo(cuota.data)[0];
  const r = reserva.data?.[0];
  const i = incidencia.data?.[0];
  const vencida = c && c.vence < hoy;

  // Lo que requiere atención va primero (pago vencido, paquete por confirmar); lo que no tiene nada se resume en una lista compacta.
  const tarjetas: { orden: number; nodo: React.ReactNode }[] = [];
  const sinNovedad: { href: string; titulo: string; texto: string }[] = [];

  if (on("comunicados")) {
    if (a)
      tarjetas.push({
        orden: 4,
        nodo: (
          <Tarjeta key="aviso" titulo="Aviso">
            <p className="font-extrabold">{a.titulo}</p>
            <p className="text-sm text-mute">{fechaCorta(a.creado_en)}</p>
            <Link href="/residente/comunidad" className={ENLACE}>
              Ver comunicados
            </Link>
          </Tarjeta>
        ),
      });
    else sinNovedad.push({ href: "/residente/comunidad", titulo: "Avisos", texto: "Sin avisos nuevos" });
  }

  if (on("paqueteria")) {
    if (p)
      tarjetas.push({
        orden: p.estado === "recibido" && !p.sin_recibir_en ? 1 : 5,
        nodo: (
          <Tarjeta key="paquete" titulo={p.estado === "recibido" && !p.sin_recibir_en ? "¿Recibiste tu entrega?" : "Entregas"}>
            <div className="space-y-2">
              <p className="font-extrabold">{p.mensajeria ?? "Entrega"}</p>
              {p.estado === "recibido" ? (
                p.sin_recibir_en ? <Etiqueta tono="ambar">Dijiste que no la tienes</Etiqueta> : <RespuestaEntrega entrega={p} volver="/residente" />
              ) : (
                <Etiqueta tono="ambar">Esperado</Etiqueta>
              )}
            </div>
            <Link href="/residente/visitas#paquetes" className={ENLACE}>
              Avisar otro paquete
            </Link>
          </Tarjeta>
        ),
      });
    else sinNovedad.push({ href: "/residente/visitas#paquetes", titulo: "Entregas", texto: "Ninguna esperada · Avisar" });
  }

  if (propietario && aFavor > 0.009)
    tarjetas.push({
      orden: 6,
      nodo: (
        <Tarjeta key="favor" titulo="Saldo a favor">
          <p className="text-3xl font-extrabold">{MXN.format(aFavor)}</p>
          <p className="text-sm text-mute">Ya está depositado en tu cuenta de la unidad; se aplicará a tus cuotas.</p>
        </Tarjeta>
      ),
    });

  if (propietario) {
    if (c)
      tarjetas.push({
        orden: vencida ? 0 : 3,
        nodo: (
          <Tarjeta key="pago" titulo={vencida ? "Pago vencido" : "Próximo pago"}>
            <p className={`text-3xl font-extrabold ${vencida ? "text-red" : ""}`}>{MXN.format(Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado))}</p>
            <p className="text-sm">{c.concepto}</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-mute">{vencida ? "Venció" : "Vence"} {fechaCorta(`${c.vence}T12:00:00`)}</span>
              {vencida && <Etiqueta tono="rojo">Vencida</Etiqueta>}
            </div>
            <BotonPagar cuotaId={c.id} saldo={Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)} />
            <DatosDePago supabase={supabase} condominioId={condominioId} unidad={unidad} />
          </Tarjeta>
        ),
      });
    else sinNovedad.push({ href: "/residente/perfil", titulo: "Pagos", texto: "Estás al corriente" });
  }

  if (on("reservaciones")) {
    if (r)
      tarjetas.push({
        orden: 7,
        nodo: (
          <Tarjeta key="reserva" titulo="Reservaciones">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                {r.area} · {fechaCorta(`${r.fecha}T12:00:00`)}
              </span>
              <Etiqueta tono={estadoReserva(r.estado).tono}>{estadoReserva(r.estado).texto}</Etiqueta>
            </div>
            <Link href="/residente/comunidad#reservaciones" className={ENLACE}>
              Ver o solicitar reservaciones
            </Link>
          </Tarjeta>
        ),
      });
    else sinNovedad.push({ href: "/residente/comunidad#reservaciones", titulo: "Reservaciones", texto: "Ninguna próxima · Solicitar" });
  }

  if (on("incidencias")) {
    if (i)
      tarjetas.push({
        orden: 8,
        nodo: (
          <Tarjeta key="incidencia" titulo="Incidencia activa">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{i.categoria}</span>
              <Etiqueta tono="azul">{mayuscula(i.estado.replace(/_/g, " "))}</Etiqueta>
            </div>
            <Link href="/residente/comunidad#incidencias" className={ENLACE}>
              Ver mis incidencias
            </Link>
          </Tarjeta>
        ),
      });
    else sinNovedad.push({ href: "/residente/comunidad#incidencias", titulo: "Incidencias", texto: "Ninguna abierta · Reportar" });
  }
  tarjetas.sort((x, y) => x.orden - y.orden);

  return (
    <>
      <h1 className="sr-only">Inicio</h1>
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      <AvisoBloqueo b={bloqueo} interfon={on("interfon")} />
      {avisoPorFirmar && (
        <Link href="/residente/aviso" className="block rounded-xl border-2 border-navy bg-green-soft p-4 text-sm">
          <strong>Firma el aviso de privacidad.</strong> Es necesario para recibir cada mes el estado de cuenta del banco. <span className="font-semibold underline">Leer y firmar</span>
        </Link>
      )}
      {faltanDatos && (
        <Link href="/residente/perfil#mis-datos" className="block rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">
          <strong>Completa tus datos.</strong> Falta confirmar tu teléfono o celular. <span className="font-semibold underline">Completar ahora</span>
        </Link>
      )}
      {/* Lo que no puede esperar (pago vencido, paquete por recoger) va antes de los accesos. */}
      {tarjetas.filter((t) => t.orden <= 1).map((t) => t.nodo)}
      <div className="grid grid-cols-2 gap-3">
        {BOTONES.filter((b) => on(b.modulo)).map(({ href, etiqueta, icono: Icono }) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-24 flex-col items-center justify-center gap-2 border-2 border-navy bg-acceso p-3 text-center text-lg font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] ${PRESION}`}
          >
            <Icono size={30} />
            {etiqueta}
          </Link>
        ))}
        {!!unidad && (
          <Link
            href="/residente/perfil#avisar-pago"
            className={`col-span-2 flex min-h-16 items-center justify-center gap-3 border-2 border-navy bg-orange p-3 text-center text-lg font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] ${PRESION}`}
          >
            <HandCoins size={28} />
            Avisar mi pago
          </Link>
        )}
      </div>

      {on("interfon") && !!unidad && (
        <Link href="/residente/interfon" className={`flex min-h-16 items-center gap-3 border-2 border-navy bg-surface p-3 shadow-[6px_6px_0_var(--navy)] ${PRESION}`}>
          <BellRing size={28} aria-hidden className="shrink-0" />
          <span className="flex-1">
            <span className="block font-extrabold">Caseta</span>
            <span className="block text-sm text-mute">{porDevolver ? `Te llamó por ${porDevolver.visitante}. Toca para hablar con el vigilante` : mensajesCaseta ? `${mensajesCaseta} mensaje${mensajesCaseta === 1 ? "" : "s"} sin leer` : "Llamadas y mensajes con vigilancia"}</span>
          </span>
          <ChevronRight size={20} aria-hidden />
        </Link>
      )}

      {comite && (
        <Link href="/residente/comite" className={`flex min-h-16 items-center gap-3 border-2 border-navy bg-surface p-3 shadow-[6px_6px_0_var(--navy)] ${PRESION}`}>
          <ChartColumn size={28} aria-hidden className="shrink-0" />
          <span className="flex-1">
            <span className="block font-extrabold">Comité</span>
            <span className="block text-sm text-mute">Reporte financiero del condominio</span>
          </span>
          <ChevronRight size={20} aria-hidden />
        </Link>
      )}

      {tarjetas.filter((t) => t.orden > 1).map((t) => t.nodo)}

      {!!sinNovedad.length && (
        <section aria-label="Sin novedades" className="divide-y divide-line border-2 border-navy bg-surface">
          {sinNovedad.map((v) => (
            <Link key={v.titulo} href={v.href} className={`flex min-h-12 touch-manipulation items-center justify-between gap-3 px-4 py-2 active:bg-track ${FOCO}`}>
              <span className="font-extrabold">{v.titulo}</span>
              <span className="flex items-center gap-1 text-right text-sm text-mute">
                {v.texto}
                <ChevronRight size={18} aria-hidden />
              </span>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
