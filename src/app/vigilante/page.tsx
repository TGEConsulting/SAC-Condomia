import { Enlace as Link } from "@/app/enlace";
import { QrCode, UserRound, Package, Flag, TriangleAlert, ShieldAlert, HardHat, BellRing, type LucideIcon } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { hoyISO } from "@/lib/fechas";
import { emitirSOS, marcarEnterado } from "./acciones";
import { PreguntaSalida } from "./pregunta-salida";
import { BotonEnvio } from "@/app/admin/componentes";

export const metadata = { title: "Inicio · Vigilancia" };

const HORAS_PARA_PREGUNTAR = 3;
/** Momento desde el que una visita lleva «varias horas» dentro. Fuera del componente, como marcaDeTiempo en maestro, porque la regla de pureza de React no deja leer la hora al dibujar. */
const desdeHace = (horas: number) => new Date(Date.now() - horas * 3600000).toISOString();

/** `soloComputadora`: en el celular no sale el botón, porque ahí Incidencias se abre desde la pestaña de la barra de abajo. */
const BOTONES: { href: string; etiqueta: string; icono: LucideIcon; modulo: string; soloComputadora?: boolean }[] = [
  { href: "/vigilante/interfon", etiqueta: "Llamar a una casa", icono: BellRing, modulo: "interfon" },
  { href: "/vigilante/validar", etiqueta: "Validar QR", icono: QrCode, modulo: "visitas" },
  { href: "/vigilante/sin-qr", etiqueta: "Visita sin QR", icono: UserRound, modulo: "visitas" },
  { href: "/vigilante/proveedores", etiqueta: "Proveedores", icono: HardHat, modulo: "proveedores" },
  { href: "/vigilante/paquetes", etiqueta: "Entregas / Servicios", icono: Package, modulo: "paqueteria" },
  { href: "/vigilante/ronda", etiqueta: "Ronda", icono: Flag, modulo: "rondas" },
  { href: "/vigilante/incidencias", etiqueta: "Incidencias", icono: TriangleAlert, modulo: "incidencias", soloComputadora: true },
];

export default async function Inicio({ searchParams }: { searchParams: Promise<{ sos?: string; salida?: string; ronda?: string; enterado?: string }> }) {
  const { sos, salida, ronda, enterado } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const on = (k: string) => moduloActivo(condominio.modulos, k);
  const { count } = await supabase
    .from("paquetes")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "esperado");
  const { count: visitasEsperadas } = await supabase
    .from("visitas")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .or(`fecha.eq.${hoyISO()},and(fecha.lte.${hoyISO()},fecha_hasta.gte.${hoyISO()})`);
  const { count: visitasDentro } = await supabase
    .from("visitas")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "ingreso")
    .is("salida_en", null)
    .not("ingreso_en", "is", null);

  // La lista de bloqueadas solo da números de casa; si no se puede consultar, el botón va sin contador.
  const { data: bloqueadas } = await supabase.rpc("unidades_bloqueadas_caseta", { p_condominio: condominioId });
  const nBloqueadas = Array.isArray(bloqueadas) ? bloqueadas.length : null;
  const filaLista = "flex min-h-14 touch-manipulation items-center justify-between gap-3 border-2 border-navy bg-surface px-4 font-extrabold active:bg-track focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
  const contador = (n: number | null | undefined) => (
    <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 px-2 ${n ? "border-navy bg-orange text-tinta-fija" : "border-line bg-track text-mute"}`}>{n ?? 0}</span>
  );

  // Visitas que llevan varias horas dentro: se pregunta a la caseta si ya salieron.
  const hoy = hoyISO();
  const { data: muchoTiempo } = on("visitas")
    ? await supabase
        .from("visitas")
        .select("id, visitante, unidad, ingreso_en")
        .eq("condominio_id", condominioId)
        .eq("estado", "ingreso")
        .is("salida_en", null)
        .lt("ingreso_en", desdeHace(HORAS_PARA_PREGUNTAR))
        .order("ingreso_en")
        .limit(20)
    : { data: null };
  const entro = (iso: string) => {
    const d = new Date(iso);
    const dia = d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
    const hora = d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" });
    return dia === hoy ? `hoy a las ${hora}` : `el ${d.toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" })} a las ${hora}`;
  };

  const { count: mensajesSinLeer } = on("interfon")
    ? await supabase.from("interfon_mensajes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("de", "casa").is("leido_en", null)
    : { count: 0 };

  // Pendientes que la caseta debe ver al entrar: siguen arriba de los botones hasta que se toca «Enterado».
  const [visitasNuevas, entregasNuevas, mensajesNuevos] = await Promise.all([
    on("visitas")
      ? supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo").eq("condominio_id", condominioId).eq("estado", "pendiente").is("enterado_en", null).or(`fecha.eq.${hoy},and(fecha.lte.${hoy},fecha_hasta.gte.${hoy})`).order("creado_en").limit(30)
      : Promise.resolve({ data: [] as never[] }),
    on("paqueteria")
      ? supabase.from("paquetes").select("id, unidad, mensajeria, modo, fecha_estimada").eq("condominio_id", condominioId).eq("estado", "esperado").is("enterado_en", null).order("creado_en").limit(30)
      : Promise.resolve({ data: [] as never[] }),
    on("interfon")
      ? supabase.from("interfon_mensajes").select("id, unidad, texto, creado_en").eq("condominio_id", condominioId).eq("de", "casa").is("leido_en", null).order("creado_en", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  // Un renglón por casa con su mensaje más reciente.
  const porCasa = new Map<string, { id: string; unidad: string; texto: string; total: number }>();
  for (const m of (mensajesNuevos.data ?? []) as { id: string; unidad: string; texto: string }[]) {
    const previo = porCasa.get(m.unidad);
    if (previo) previo.total++;
    else porCasa.set(m.unidad, { id: m.id, unidad: m.unidad, texto: m.texto, total: 1 });
  }
  const casasConMensaje = [...porCasa.values()];
  const MODO_ENTREGA: Record<string, string> = { puerta: "Entregar en su puerta", vigilancia: "La atiende en vigilancia: no recibir", llamar: "Llamar a la casa cuando llegue" };
  const hayPendientes = !!(visitasNuevas.data?.length || entregasNuevas.data?.length || casasConMensaje.length);
  const botonEnterado = "min-h-12 shrink-0 touch-manipulation rounded-lg border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
  const tarjetaPendiente = "flex items-center justify-between gap-3 rounded-xl border-2 border-orange bg-surface p-3";

  // Burbujas de los botones: visitas esperadas hoy, entregas esperadas y mensajes de las casas sin leer.
  const burbujas: Record<string, number> = { "/vigilante/validar": visitasEsperadas ?? 0, "/vigilante/paquetes": count ?? 0, "/vigilante/interfon": mensajesSinLeer ?? 0 };
  const textoBurbuja: Record<string, string> = { "/vigilante/validar": "visitas esperadas", "/vigilante/paquetes": "entregas esperadas", "/vigilante/interfon": "mensajes sin leer" };

  return (
    <>
      <h1 className="sr-only">Inicio</h1>
      {sos && (sos === "error" || sos === "reciente" ? (
        <p role="alert" className="border-2 border-red bg-red-soft p-3 font-semibold text-red">
          {sos === "error"
            ? "No se pudo enviar el SOS. Intenta de nuevo o llama a la administración."
            : "Ya se envió una alerta SOS hace unos segundos; la administración ya fue avisada. Si es otra emergencia, espera 30 segundos o llama a la administración."}
        </p>
      ) : (
        <p role="status" className="border-2 border-navy bg-green-soft p-3 font-extrabold">
          ✓ Alerta SOS enviada a la administración y al comité.
        </p>
      ))}
      <details className="border-2 border-navy bg-peligro-fijo">
        <summary className="flex min-h-16 cursor-pointer list-none touch-manipulation items-center justify-center gap-3 text-xl font-extrabold text-white active:bg-peligro-fijo-activo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
          <ShieldAlert size={28} /> SOS
        </summary>
        <form action={emitirSOS} className="space-y-3 border-t-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold">Confirma el tipo de emergencia. Se avisará de inmediato a la administración y al comité.</p>
          <label className="block text-sm font-semibold">
            Tipo de emergencia
          <select name="motivo" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base font-normal" defaultValue="Otra emergencia">
            {["Médica", "Incendio", "Robo o intrusión", "Riña o agresión", "Otra emergencia"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          </label>
          <label className="block text-sm font-semibold">
            Detalle (opcional)
            <input name="detalle" maxLength={200} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base font-normal" />
          </label>
          <BotonEnvio pendiente="Enviando alerta…" className="min-h-14 w-full touch-manipulation border-2 border-navy bg-peligro-fijo text-lg font-extrabold text-white active:bg-peligro-fijo-activo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">Enviar alerta SOS</BotonEnvio>
        </form>
      </details>
      {salida === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar la salida. Intenta de nuevo.</p>}
      {salida && salida !== "error" && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada.</p>}
      {ronda && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Ronda cerrada. Quedó en la bitácora.</p>}

      {enterado === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo marcar como enterado. Intenta de nuevo.</p>}
      {hayPendientes && (
        <section aria-labelledby="pendientes" className="space-y-2">
          <h2 id="pendientes" className="text-lg">Avisos nuevos para la caseta</h2>
          {(visitasNuevas.data ?? []).map((v) => (
            <div key={v.id} className={tarjetaPendiente}>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase text-orange-dark">Visita esperada</p>
                <p className="break-words font-extrabold">{v.visitante} · Casa {v.unidad}</p>
                <p className="text-sm text-mute">{[v.tipo, v.horario, v.vehiculo].filter(Boolean).join(" · ")}</p>
              </div>
              <form action={marcarEnterado.bind(null, "visita", v.id)}>
                <BotonEnvio className={botonEnterado} pendiente="…">Enterado<span className="sr-only">: visita de {v.visitante}</span></BotonEnvio>
              </form>
            </div>
          ))}
          {(entregasNuevas.data ?? []).map((p) => (
            <div key={p.id} className={tarjetaPendiente}>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase text-orange-dark">Paquete esperado</p>
                <p className="break-words font-extrabold">{p.mensajeria ?? "Entrega"} · Casa {p.unidad ?? "—"}</p>
                <p className="text-sm text-mute">{on("interfon") && Array.isArray(bloqueadas) && bloqueadas.map(String).includes(p.unidad ?? "") ? "Casa bloqueada: no se le llama" : (MODO_ENTREGA[p.modo] ?? "")}</p>
              </div>
              <form action={marcarEnterado.bind(null, "paquete", p.id)}>
                <BotonEnvio className={botonEnterado} pendiente="…">Enterado<span className="sr-only">: paquete de la casa {p.unidad ?? ""}</span></BotonEnvio>
              </form>
            </div>
          ))}
          {casasConMensaje.map((m) => (
            <div key={m.unidad} className={tarjetaPendiente}>
              <Link href={`/vigilante/interfon/mensajes/${encodeURIComponent(m.unidad)}`} className="min-w-0 touch-manipulation">
                <p className="text-xs font-extrabold uppercase text-orange-dark">Mensaje sin leer{m.total > 1 ? ` (${m.total})` : ""}</p>
                <p className="font-extrabold">Casa {m.unidad}</p>
                <p className="line-clamp-2 break-words text-sm">{m.texto}</p>
              </Link>
              <form action={marcarEnterado.bind(null, "mensaje", m.id)}>
                <BotonEnvio className={botonEnterado} pendiente="…">Enterado<span className="sr-only">: mensaje de la casa {m.unidad}</span></BotonEnvio>
              </form>
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        {BOTONES.filter((b) => on(b.modulo)).map(({ href, etiqueta, icono: Icono, soloComputadora }) => {
          const pendientes = burbujas[href] ?? 0;
          return (
          <Link
            key={href}
            href={href}
            aria-label={pendientes ? `${etiqueta}, ${textoBurbuja[href]}: ${pendientes}` : undefined}
            className={`relative flex min-h-32 flex-col items-center justify-center gap-2 border-2 border-navy bg-acceso p-3 text-center text-lg font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] touch-manipulation transition-[translate,box-shadow] duration-100 active:translate-x-1 active:translate-y-1 active:shadow-[2px_2px_0_var(--navy)] motion-reduce:transition-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue ${soloComputadora ? "max-md:hidden" : ""}`}
          >
            <Icono size={32} />
            {etiqueta}
            {pendientes > 0 && (
              <span aria-hidden className="absolute -right-2 -top-2 flex h-9 min-w-9 items-center justify-center rounded-full border-2 border-navy bg-orange px-2 text-base font-extrabold text-tinta-fija">
                {pendientes > 99 ? "99+" : pendientes}
              </span>
            )}
          </Link>
          );
        })}
      </div>

      {/* Debajo de los botones: aparece después de cargar y no debe empujarlos justo cuando se van a tocar. */}
      {!!muchoTiempo?.length && <PreguntaSalida visitas={muchoTiempo.map((v) => ({ id: v.id, visitante: v.visitante, unidad: v.unidad, entro: entro(v.ingreso_en as string) }))} />}

      {on("visitas") && (
        <>
          <Link href="/vigilante/salidas" className={filaLista}>
            Visitas dentro del condominio
            {contador(visitasDentro)}
          </Link>
          <Link href="/vigilante/visitas" className={filaLista}>
            Visitas esperadas
            {contador(visitasEsperadas)}
          </Link>
        </>
      )}
      {on("paqueteria") && (
        <Link href="/vigilante/paquetes-esperados" className={filaLista}>
          Entregas esperadas
          {contador(count)}
        </Link>
      )}
      <Link href="/vigilante/bloqueadas" className={filaLista}>
        Unidades bloqueadas
        {nBloqueadas !== null && contador(nBloqueadas)}
      </Link>

    </>
  );
}
