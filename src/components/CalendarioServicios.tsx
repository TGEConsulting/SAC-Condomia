"use client";

import { useMemo, useRef, useState, useTransition, useEffect } from "react";
import { confirmar } from "@/app/confirmar";
import { useAtraparFoco } from "@/lib/atrapar-foco";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Bug, CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Droplets, Gavel, Hammer, PaintRoller, PartyPopper, Pencil, Plus, Search, ShieldCheck, Sparkles, Trash2, Trees, Users, Waves, Wrench, X, Zap } from "lucide-react";
import { infoServicio, RESERVACION, SERVICIOS, type EventoServicio, type RespuestaServicio } from "@/lib/servicios";

const ICONOS: Record<string, React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>> = {
  limpieza: Sparkles,
  jardineria: Trees,
  alberca: Waves,
  fumigacion: Bug,
  basura: Trash2,
  mantenimiento: Wrench,
  electrico: Zap,
  agua: Droplets,
  elevador: ArrowUpDown,
  pintura: PaintRoller,
  seguridad: ShieldCheck,
  asamblea: Gavel,
  junta: Users,
  reparacion: Hammer,
  inspeccion: ClipboardCheck,
  evento: PartyPopper,
  otro: CalendarDays,
  reservacion: CalendarCheck,
};

const DIAS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
const campo = "mt-1 min-h-11 w-full rounded-lg border-2 border-navy bg-bg px-3";
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "");

/** Icono colorido del servicio. */
export function IconoServicio({ servicio, tam = 28, opaco = false }: { servicio: string; tam?: number; opaco?: boolean }) {
  const info = infoServicio(servicio);
  const Icono = ICONOS[info.clave] ?? CalendarDays;
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: tam, height: tam, background: info.color, opacity: opaco ? 0.35 : 1 }}>
      <Icono size={Math.round(tam * 0.56)} color="#fff" strokeWidth={2.2} />
    </span>
  );
}

interface Props {
  /** Título de la pantalla; el mes en curso se muestra a su derecha. */
  titulo?: string;
  eventos: EventoServicio[];
  /** Fecha de hoy (AAAA-MM-DD, hora de México) calculada en el servidor. */
  hoy: string;
  guardar?: (fd: FormData) => Promise<RespuestaServicio>;
  eliminar?: (id: string, serie: boolean) => Promise<RespuestaServicio>;
}

const aISO = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function CalendarioServicios({ titulo, eventos, hoy, guardar, eliminar }: Props) {
  const router = useRouter();
  const editable = !!guardar && !!eliminar;
  const [a0, m0] = hoy.split("-").map(Number);
  const [mes, setMes] = useState({ a: a0, m: m0 });
  const [sel, setSel] = useState(hoy);
  const [vista, setVista] = useState<"mes" | "agenda">("mes");
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [forma, setForma] = useState<{ evento?: EventoServicio; fecha: string } | null>(null);
  const [aviso, setAviso] = useState<RespuestaServicio | null>(null);
  const [pendiente, iniciar] = useTransition();

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return eventos.filter((e) => (filtro === "todos" || e.servicio === filtro) && (!q || `${e.titulo} ${e.lugar ?? ""} ${e.proveedor ?? ""} ${infoServicio(e.servicio).etiqueta}`.toLowerCase().includes(q)));
  }, [eventos, filtro, busca]);
  const porDia = useMemo(() => {
    const mapa = new Map<string, EventoServicio[]>();
    for (const e of visibles) mapa.set(e.fecha, [...(mapa.get(e.fecha) ?? []), e]);
    for (const l of mapa.values()) l.sort((x, y) => (x.hora_inicio ?? "").localeCompare(y.hora_inicio ?? ""));
    return mapa;
  }, [visibles]);

  // Cuadrícula de 6 semanas, de lunes a domingo.
  const celdas = useMemo(() => {
    const primero = new Date(Date.UTC(mes.a, mes.m - 1, 1));
    const desfase = (primero.getUTCDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(mes.a, mes.m - 1, 1 - desfase + i));
      return { iso: aISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), dia: d.getUTCDate(), delMes: d.getUTCMonth() === mes.m - 1 };
    });
  }, [mes]);

  const nombreMes = new Date(Date.UTC(mes.a, mes.m - 1, 1)).toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
  const irMes = (delta: number) => {
    const d = new Date(Date.UTC(mes.a, mes.m - 1 + delta, 1));
    setMes({ a: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };
  const irHoy = () => {
    setMes({ a: a0, m: m0 });
    setSel(hoy);
  };
  const fechaLarga = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  const delDia = porDia.get(sel) ?? [];
  const agenda = useMemo(() => {
    const desde = aISO(mes.a, mes.m, 1);
    return [...porDia.entries()].filter(([f]) => f >= desde).sort(([x], [y]) => x.localeCompare(y));
  }, [porDia, mes]);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!guardar) return;
    const fd = new FormData(e.currentTarget);
    iniciar(async () => {
      const r = await guardar(fd);
      if (r.ok) {
        setForma(null);
        setAviso(r);
        router.refresh();
      } else setAviso(r);
    });
  }
  async function borrar(ev: EventoServicio, serie: boolean) {
    if (!eliminar) return;
    if (!(await confirmar(serie ? "¿Eliminar toda la serie de este servicio?" : `¿Eliminar «${ev.titulo}»?`, { accion: "Eliminar" }))) return;
    iniciar(async () => {
      const r = await eliminar(ev.id, serie);
      setAviso(r);
      if (r.ok) {
        setForma(null);
        router.refresh();
      }
    });
  }

  // Escape cierra el diálogo de programar o editar; Tab no sale de él y al cerrar el foco vuelve a donde estaba.
  const abierto = !!forma;
  const dialogo = useRef<HTMLDivElement>(null);
  useAtraparFoco(dialogo, abierto && editable);
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setForma(null);
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  // La categoría de reservaciones solo se ofrece si hay alguna que mostrar.
  const categorias = eventos.some((e) => e.servicio === RESERVACION.clave) ? [...SERVICIOS, RESERVACION] : SERVICIOS;

  const tarjetaEvento = (ev: EventoServicio) => {
    const info = infoServicio(ev.servicio);
    const cancelado = ev.estado === "cancelado";
    const reserva = ev.servicio === RESERVACION.clave;
    return (
      <li key={ev.id} className="flex gap-3 rounded-lg border-2 border-navy bg-bg p-3">
        <IconoServicio servicio={ev.servicio} tam={36} opaco={cancelado} />
        <div className="min-w-0 flex-1 text-sm">
          <p className={`font-extrabold ${cancelado ? "line-through opacity-60" : ""}`}>{ev.titulo}</p>
          <p className="text-xs text-mute">
            {info.etiqueta}
            {ev.hora_inicio ? ` · ${hhmm(ev.hora_inicio)}${ev.hora_fin ? `–${hhmm(ev.hora_fin)}` : ""}` : ""}
            {ev.lugar ? ` · ${ev.lugar}` : ""}
          </p>
          {ev.proveedor && <p className="text-xs text-mute">Proveedor: {ev.proveedor}</p>}
          {ev.descripcion && <p className="mt-1 whitespace-pre-line">{ev.descripcion}</p>}
          <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-bold ${ev.estado === "programado" ? "bg-blue-soft text-blue" : ev.estado === "realizado" ? "bg-green-soft" : "bg-red-soft text-red"}`}>
            {reserva ? "Reservado" : ev.estado === "programado" ? "Programado" : ev.estado === "realizado" ? "Realizado" : "Cancelado"}
          </span>
        </div>
        {editable && !reserva && (
          <button type="button" onClick={() => setForma({ evento: ev, fecha: ev.fecha })} aria-label={`Editar ${ev.titulo}`} className="grid size-11 shrink-0 place-items-center rounded-lg border-2 border-navy bg-surface">
            <Pencil size={16} />
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        {titulo ? <h1 className="text-2xl sm:text-3xl">{titulo}</h1> : <span />}
        <h2 className="shrink-0 text-base font-extrabold first-letter:uppercase sm:text-lg">{nombreMes}</h2>
      </div>
      <section className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)] sm:p-5">
    <div className="space-y-3" data-no-swipe>
      {aviso && (
        <p role={aviso.ok ? "status" : "alert"} className={`rounded-lg border-2 border-navy p-3 text-sm font-semibold ${aviso.ok ? "bg-green-soft" : "bg-red-soft text-red"}`}>
          {aviso.mensaje}
        </p>
      )}

      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar servicio…" aria-label="Buscar servicio" className="min-h-11 w-full rounded-lg border-2 border-navy bg-bg pl-9 pr-3 text-sm" />
        </label>
      </div>

      <div className="flex items-center gap-2">
        <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar por servicio" className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-navy bg-bg px-2 text-sm sm:flex-none">
          <option value="todos">Todos</option>
          {categorias.map((s) => (
            <option key={s.clave} value={s.clave}>
              {s.etiqueta}
            </option>
          ))}
        </select>
        {editable && (
          <button type="button" onClick={() => setForma({ fecha: sel })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border-2 border-navy bg-green px-3 text-sm font-extrabold text-tinta-fija">
            <Plus size={16} /> Programar
          </button>
        )}
      </div>

      <div className="flex flex-nowrap items-center gap-2">
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => irMes(-1)} aria-label="Mes anterior" className="grid size-11 place-items-center rounded-full border-2 border-navy bg-surface">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => irMes(1)} aria-label="Mes siguiente" className="grid size-11 place-items-center rounded-full border-2 border-navy bg-surface">
            <ChevronRight size={18} />
          </button>
          <button type="button" onClick={irHoy} className="min-h-11 rounded-full bg-track px-2 text-xs font-bold sm:px-3 sm:text-sm">
            Hoy
          </button>
        </div>
        <span className="flex-1" />
        <div className="flex shrink-0 gap-2 text-xs font-bold sm:text-sm">
          {(["mes", "agenda"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setVista(v)} aria-pressed={vista === v} className={`min-h-11 rounded-full border-2 border-navy px-2 sm:px-3 ${vista === v ? "bg-green text-tinta-fija" : "bg-surface"}`}>
              {v === "mes" ? "Mes" : "Agenda"}
            </button>
          ))}
        </div>
      </div>

      {vista === "mes" ? (
        <div className="overflow-hidden rounded-lg border-2 border-navy bg-surface">
          <div className="grid grid-cols-7 border-b-2 border-navy bg-track text-center text-xs font-extrabold text-mute">
            {DIAS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {celdas.map((c) => {
              const lista = porDia.get(c.iso) ?? [];
              const esHoy = c.iso === hoy;
              const esSel = c.iso === sel;
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => setSel(c.iso)}
                  aria-label={`${fechaLarga(c.iso)}${lista.length ? `, ${lista.length} servicio${lista.length > 1 ? "s" : ""}` : ""}`}
                  aria-pressed={esSel}
                  className={`flex h-12 min-w-0 flex-col overflow-hidden border-b border-r border-line px-1 py-px text-left sm:h-[107px] sm:py-1 ${esSel ? "bg-green-soft" : ""} ${c.delMes ? "" : "bg-track text-mute"}`}
                >
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-extrabold ${esHoy ? "bg-primary text-primary-foreground" : ""}`}>{c.dia}</span>
                  {/* Móvil: solo iconos; escritorio: icono + título */}
                  <span className="flex gap-0.5 sm:hidden">
                    {lista.slice(0, lista.length > 3 ? 2 : 3).map((ev) => (
                      <IconoServicio key={ev.id} servicio={ev.servicio} tam={12} opaco={ev.estado === "cancelado"} />
                    ))}
                    {lista.length > 3 && <span className="text-xs font-bold leading-3">+{lista.length - 2}</span>}
                  </span>
                  <span className="mt-0.5 hidden space-y-0.5 sm:block">
                    {lista.slice(0, lista.length > 4 ? 3 : 4).map((ev) => (
                      <span key={ev.id} className="flex items-center gap-1 truncate text-xs font-semibold">
                        <IconoServicio servicio={ev.servicio} tam={16} opaco={ev.estado === "cancelado"} />
                        <span className={`truncate ${ev.estado === "cancelado" ? "line-through opacity-60" : ""}`}>{ev.titulo}</span>
                      </span>
                    ))}
                    {lista.length > 4 && <span className="block text-xs font-bold leading-4 text-mute">+{lista.length - 3} más</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {agenda.length ? (
            agenda.map(([f, lista]) => (
              <li key={f}>
                <p className="mb-1 text-sm font-extrabold first-letter:uppercase">{fechaLarga(f)}</p>
                <ul className="space-y-2">{lista.map(tarjetaEvento)}</ul>
              </li>
            ))
          ) : (
            <li className="text-sm text-mute">No hay servicios programados desde este mes.</li>
          )}
        </ul>
      )}

      {vista === "mes" && (
        <section aria-live="polite" className="space-y-2">
          <h3 className="font-extrabold first-letter:uppercase">{fechaLarga(sel)}</h3>
          {delDia.length ? <ul className="space-y-2">{delDia.map(tarjetaEvento)}</ul> : <p className="text-sm text-mute">Sin servicios este día.</p>}
        </section>
      )}

      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute" aria-label="Leyenda">
        {categorias.map((s) => (
          <li key={s.clave} className="flex items-center gap-1">
            <IconoServicio servicio={s.clave} tam={16} /> {s.etiqueta}
          </li>
        ))}
      </ul>

      {forma && editable && (
        <div ref={dialogo} role="dialog" aria-modal="true" aria-label={forma.evento ? "Editar servicio" : "Programar servicio"} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <form key={forma.evento?.id ?? "nuevo"} onSubmit={enviar} className="max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl border-2 border-navy bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-2xl sm:pb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">{forma.evento ? "Editar servicio" : "Programar servicio"}</h2>
              <button type="button" autoFocus onClick={() => setForma(null)} aria-label="Cerrar" className="grid size-11 place-items-center">
                <X size={20} />
              </button>
            </div>
            {forma.evento && <input type="hidden" name="id" value={forma.evento.id} />}
            <label className="block text-sm font-semibold">
              Servicio
              <select name="servicio" defaultValue={forma.evento?.servicio ?? "limpieza"} className={campo}>
                {SERVICIOS.map((s) => (
                  <option key={s.clave} value={s.clave}>
                    {s.etiqueta}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Título (opcional)
              <input name="titulo" maxLength={80} defaultValue={forma.evento?.titulo ?? ""} placeholder="Ej. Poda de áreas verdes" className={campo} />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-3 block text-sm font-semibold sm:col-span-1">
                Fecha
                <input name="fecha" type="date" required defaultValue={forma.fecha} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Inicio
                <input name="hora_inicio" type="time" defaultValue={hhmm(forma.evento?.hora_inicio ?? null)} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Fin
                <input name="hora_fin" type="time" defaultValue={hhmm(forma.evento?.hora_fin ?? null)} className={campo} />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold">
                Lugar
                <input name="lugar" maxLength={80} defaultValue={forma.evento?.lugar ?? ""} placeholder="Ej. Alberca, jardines" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Proveedor
                <input name="proveedor" maxLength={80} defaultValue={forma.evento?.proveedor ?? ""} className={campo} />
              </label>
            </div>
            <label className="block text-sm font-semibold">
              Detalles
              <textarea name="descripcion" rows={3} maxLength={500} defaultValue={forma.evento?.descripcion ?? ""} className={`${campo} py-2`} />
            </label>
            {forma.evento ? (
              <label className="block text-sm font-semibold">
                Estado
                <select name="estado" defaultValue={forma.evento.estado} className={campo}>
                  <option value="programado">Programado</option>
                  <option value="realizado">Realizado</option>
                  <option value="cancelado">Cancelado (avisa a los residentes)</option>
                </select>
              </label>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold">
                  Repetir
                  <select name="repetir" defaultValue="" className={campo}>
                    <option value="">No se repite</option>
                    <option value="semanal">Cada semana</option>
                    <option value="quincenal">Cada 2 semanas</option>
                    <option value="mensual">Cada mes</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Veces (total)
                  <input name="veces" type="number" inputMode="numeric" min={2} max={26} defaultValue={4} className={campo} />
                </label>
              </div>
            )}
            {forma.evento?.serie_id && (
              <label className="block text-sm font-semibold">
                Aplicar los cambios a
                <select name="alcance" defaultValue="solo" className={campo}>
                  <option value="solo">Solo este evento</option>
                  <option value="siguientes">Este y los siguientes</option>
                  <option value="serie">Toda la serie</option>
                </select>
                <span className="mt-1 block text-xs font-normal text-mute">Si cambias la fecha, las demás se recorren los mismos días.</span>
              </label>
            )}
            <fieldset className="space-y-1 rounded-xl border-2 border-line p-3">
              <legend className="px-1 text-sm font-extrabold">Aviso a los residentes</legend>
              <p className="text-xs text-mute">Se avisa al guardar y otra vez el día anterior. Sin ningún medio marcado, no se avisa.</p>
              <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input type="checkbox" name="aviso_app" defaultChecked={forma.evento ? forma.evento.avisar_residentes && forma.evento.aviso_app !== false : true} className="size-5 accent-green" />
                En la aplicación (notificación en el celular)
              </label>
              <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input type="checkbox" name="aviso_correo" defaultChecked={!!forma.evento?.avisar_residentes && !!forma.evento?.aviso_correo} className="size-5 accent-green" />
                Por correo
              </label>
              <label className="block text-sm font-semibold">
                Mensaje del aviso (opcional)
                <textarea name="aviso_mensaje" rows={2} maxLength={300} defaultValue={forma.evento?.aviso_mensaje ?? ""} placeholder="Ej. Por favor no estaciones autos frente a las áreas verdes." className={`${campo} py-2`} />
                <span className="mt-1 block text-xs font-normal text-mute">Va junto con la fecha, la hora y el lugar.</span>
              </label>
              {forma.evento && (
                <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                  <input type="checkbox" name="reenviar" className="size-5 accent-green" />
                  Enviar el aviso otra vez al guardar
                </label>
              )}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <button disabled={pendiente} className="min-h-11 flex-1 rounded-lg border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija disabled:opacity-60">
                {pendiente ? "Guardando…" : "Guardar"}
              </button>
              {forma.evento && (
                <>
                  <button type="button" disabled={pendiente} onClick={() => borrar(forma.evento!, false)} className="min-h-11 rounded-lg border-2 border-red px-3 text-sm font-bold text-red disabled:opacity-60">
                    Eliminar
                  </button>
                  {forma.evento.serie_id && (
                    <button type="button" disabled={pendiente} onClick={() => borrar(forma.evento!, true)} className="min-h-11 rounded-lg border-2 border-red px-3 text-sm font-bold text-red disabled:opacity-60">
                      Eliminar serie
                    </button>
                  )}
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
      </section>
    </>
  );
}
