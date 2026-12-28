import { Enlace as Link } from "@/app/enlace";
import { autorizacionEntrega, cierreEntrega } from "@/lib/entregas";
import { POR_REGLA } from "@/lib/interfon";
import { contextoRol } from "@/lib/contexto";
import { haceDias } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { TIPO_VISITA } from "../tarjeta-visita";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Bitácora · Vigilancia" };

const ZONA = "America/Mexico_City";
const DIAS = 7;
const VISTAS = { todo: "Todo", visitas: "Visitas", paquetes: "Entregas" } as const;
type Vista = keyof typeof VISTAS;
type Evento = { clave: string; cuando: string; clase: "visita" | "paquete" | "ronda" | "sos"; titulo: string; detalle?: string; nota?: string; foto?: { ruta: string | null; alt: string } };

const ETIQUETA: Record<Evento["clase"], string> = { visita: "Visita", paquete: "Paquete", ronda: "Ronda", sos: "SOS" };
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
const diaClave = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA });
const diaTexto = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });

/** Lo que pasó por la caseta en los últimos 7 días: ingresos de visitas (con la foto de la placa), paquetes recibidos, rondas y alertas. */
export default async function Bitacora({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const vista: Vista = ver === "visitas" || ver === "paquetes" ? ver : "todo";
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const desde = haceDias(DIAS);
  const [visitas, paquetes, rondas, sos] = await Promise.all([
    vista === "paquetes"
      ? { data: null }
      : supabase.from("visitas").select("id, visitante, unidad, tipo, vehiculo, ingreso_en, salida_en, salida_automatica, cierre_comentario, foto_placa, interfon_regla_id").eq("condominio_id", condominioId).eq("estado", "ingreso").gte("ingreso_en", desde).order("ingreso_en", { ascending: false }).limit(500),
    vista === "visitas"
      ? { data: null }
      : supabase.from("paquetes").select("id, unidad, mensajeria, guia, estado, llegada_en, foto_url, origen, modo, autorizada, interfon_regla_id, cierre_automatico, cierre_comentario").eq("condominio_id", condominioId).gte("llegada_en", desde).order("llegada_en", { ascending: false }).limit(300),
    vista === "todo"
      ? supabase.from("rondas").select("id, puntos, novedad, cerrada_en").eq("condominio_id", condominioId).gte("cerrada_en", desde).order("cerrada_en", { ascending: false }).limit(60)
      : { data: null },
    vista === "todo"
      ? supabase.from("alertas_sos").select("id, creado_en").eq("condominio_id", condominioId).gte("creado_en", desde).order("creado_en", { ascending: false }).limit(20)
      : { data: null },
  ]);

  const eventos: Evento[] = [
    ...(visitas.data ?? []).map((v): Evento => ({
      clave: `v${v.id}`,
      cuando: v.ingreso_en!,
      clase: "visita",
      titulo: `${v.visitante} · unidad ${v.unidad ?? "—"}`,
      detalle: [TIPO_VISITA[v.tipo] ?? v.tipo, v.vehiculo, v.interfon_regla_id && POR_REGLA].filter(Boolean).join(" · "),
      nota: v.salida_en ? (v.salida_automatica ? (v.cierre_comentario ?? "Sin salida registrada") : `Salió a las ${hora(v.salida_en)}${diaClave(v.salida_en) === diaClave(v.ingreso_en!) ? "" : ` del ${diaTexto(v.salida_en)}`}`) : "Sigue dentro",
      foto: { ruta: v.foto_placa, alt: `Placa de ${v.visitante}` },
    })),
    ...(paquetes.data ?? []).map((p): Evento => ({
      clave: `p${p.id}`,
      cuando: p.llegada_en!,
      clase: "paquete",
      titulo: `Entrega · unidad ${p.unidad ?? "—"}`,
      detalle: [p.mensajeria, p.guia ? `guía ${p.guia}` : null, autorizacionEntrega(p).texto, autorizacionEntrega(p).modo].filter(Boolean).join(" · "),
      nota: p.cierre_comentario ?? cierreEntrega(p)?.texto ?? p.estado.replace("_", " "),
      foto: { ruta: p.foto_url, alt: `Paquete de la unidad ${p.unidad ?? ""}` },
    })),
    ...(rondas.data ?? []).map((r): Evento => ({
      clave: `r${r.id}`,
      cuando: r.cerrada_en!,
      clase: "ronda",
      titulo: `Ronda cerrada (${(r.puntos as { ok: boolean }[]).filter((p) => p.ok).length}/${(r.puntos as unknown[]).length} puntos)`,
      detalle: r.novedad ?? undefined,
    })),
    ...(sos.data ?? []).map((s): Evento => ({ clave: `s${s.id}`, cuando: s.creado_en, clase: "sos", titulo: "Alerta SOS emitida" })),
  ].sort((a, b) => b.cuando.localeCompare(a.cuando));

  const fotos = await urlsFirmadas(supabase, eventos.map((e) => e.foto?.ruta));
  const dias: { clave: string; texto: string; eventos: Evento[] }[] = [];
  for (const e of eventos) {
    const clave = diaClave(e.cuando);
    if (dias.at(-1)?.clave !== clave) dias.push({ clave, texto: diaTexto(e.cuando), eventos: [] });
    dias.at(-1)!.eventos.push(e);
  }

  return (
    <>
      <h1 className="text-2xl">Bitácora</h1>
      <p className="text-sm text-mute">Últimos {DIAS} días. Toca un día y luego un registro para ver su detalle y su foto.</p>
      <nav aria-label="Qué mostrar" className="grid grid-cols-3 gap-2">
        {(Object.keys(VISTAS) as Vista[]).map((v) => (
          <Link
            key={v}
            href={v === "todo" ? "/vigilante/bitacora" : `/vigilante/bitacora?ver=${v}`}
            aria-current={vista === v ? "page" : undefined}
            className={`flex min-h-11 touch-manipulation items-center justify-center border-2 border-navy text-sm font-extrabold ${vista === v ? "bg-green text-tinta-fija" : "bg-surface active:bg-track"}`}
          >
            {VISTAS[v]}
          </Link>
        ))}
      </nav>
      {dias.length ? (
        // Un día por renglón plegable; solo el más reciente llega abierto, así la pantalla no carga cientos de registros y fotos de golpe.
        dias.map((d, i) => (
          <details key={d.clave} open={i === 0} className="space-y-2">
            <summary className="con-flecha flex min-h-12 cursor-pointer touch-manipulation items-center border-2 border-navy bg-surface px-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
              <h2 className="text-base first-letter:uppercase">
                {d.texto} <span className="font-semibold text-mute">· {d.eventos.length}</span>
              </h2>
            </summary>
            <Renglones className="mt-2">
              {d.eventos.map((e) => (
                <Renglon key={e.clave} titulo={e.titulo} detalle={`${hora(e.cuando)} · ${ETIQUETA[e.clase]}${e.foto?.ruta ? " · con foto" : ""}`} estado={e.nota ? <span className="text-xs font-semibold text-mute first-letter:uppercase">{e.nota}</span> : undefined}>
                  {e.detalle && <p className="break-words">{e.detalle}</p>}
                  {e.foto?.ruta && <Miniatura url={fotos.get(e.foto.ruta)} alt={e.foto.alt} />}
                  {!e.detalle && !e.foto?.ruta && <p className="text-mute">Sin más detalles.</p>}
                </Renglon>
              ))}
            </Renglones>
          </details>
        ))
      ) : (
        <p className="border-2 border-navy bg-surface p-4 text-mute">No hay registros en los últimos {DIAS} días.</p>
      )}
    </>
  );
}
