import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { POR_REGLA } from "@/lib/interfon";
import { Miniatura } from "@/app/miniatura";
import { botonSecundario, celda, Etiqueta, Tabla, Titulo } from "../ui";
import { Paginacion } from "./paginacion";
import { conOrden, leerOrden, type CamposOrden, type Direccion } from "../orden-tabla";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Bitácora de visitas · Administración" };

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };
const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

function permanencia(entrada: string, salida: string) {
  const min = Math.max(0, Math.round((Date.parse(salida) - Date.parse(entrada)) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

type CampoOrden = "visitante" | "unidad" | "tipo" | "fecha" | "codigo" | "estado" | "ingreso" | "salida";
/** Columnas que se ordenan (en la base, porque la bitácora pagina en el servidor) y su dirección inicial. */
const CAMPOS_ORDEN: CamposOrden<CampoOrden> = { visitante: "asc", unidad: "asc", tipo: "asc", fecha: "desc", codigo: "asc", estado: "asc", ingreso: "desc", salida: "desc" };
const COLUMNA: Record<CampoOrden, string> = { visitante: "visitante", unidad: "unidad", tipo: "tipo", fecha: "fecha", codigo: "codigo", estado: "estado", ingreso: "ingreso_en", salida: "salida_en" };

const POR_PAGINA = 50;
const esFecha = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const filtro = "min-h-11 border-2 border-navy bg-bg px-2";

export default async function Visitas({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; tipo?: string; estado?: string; q?: string; orden?: string; dir?: string; pagina?: string }> }) {
  const sp = await searchParams;
  const orden = leerOrden(CAMPOS_ORDEN, sp.orden, sp.dir, "fecha");
  const desde = esFecha(sp.desde);
  const hasta = esFecha(sp.hasta);
  const tipo = sp.tipo && sp.tipo in TIPO ? sp.tipo : "";
  const estado = sp.estado && sp.estado in TONO ? sp.estado : "";
  // La búsqueda va dentro de un filtro .or(): se quitan los caracteres que tienen significado ahí.
  const q = (sp.q ?? "").replace(/[^\p{L}\p{N} .\-]/gu, " ").trim().slice(0, 60);
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);

  const { supabase, condominioId } = await contextoAdmin();
  let consulta = supabase.from("visitas").select("*", { count: "exact" }).eq("condominio_id", condominioId);
  if (desde) consulta = consulta.gte("fecha", desde);
  if (hasta) consulta = consulta.lte("fecha", hasta);
  if (tipo) consulta = consulta.eq("tipo", tipo);
  if (estado) consulta = consulta.eq("estado", estado);
  if (q) consulta = consulta.or(`visitante.ilike.%${q}%,unidad.ilike.%${q}%,codigo.ilike.%${q}%`);
  // Los criterios siguientes mantienen estable el orden entre visitas iguales, para que ninguna se salte al cambiar de página.
  // Las visitas sin ingreso o sin salida van al final en cualquier dirección.
  if (orden.campo !== "fecha") consulta = consulta.order(COLUMNA[orden.campo], { ascending: orden.dir === "asc", nullsFirst: false });
  const { data, count } = await consulta
    .order("fecha", { ascending: orden.campo === "fecha" ? orden.dir === "asc" : false })
    .order("creado_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);

  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const primera = total ? (pagina - 1) * POR_PAGINA + 1 : 0;
  const ultima = Math.min(pagina * POR_PAGINA, total);
  const hayFiltro = !!(desde || hasta || tipo || estado || q);
  const filtros = () => {
    const p = new URLSearchParams();
    if (desde) p.set("desde", desde);
    if (hasta) p.set("hasta", hasta);
    if (tipo) p.set("tipo", tipo);
    if (estado) p.set("estado", estado);
    if (q) p.set("q", q);
    return p;
  };
  const enlace = (n: number) => {
    const p = conOrden(filtros(), CAMPOS_ORDEN, orden, "fecha");
    if (n > 1) p.set("pagina", String(n));
    const cadena = p.toString();
    return cadena ? `/admin/visitas?${cadena}` : "/admin/visitas";
  };
  const enlaceOrden = (campo: string, dir: Direccion) => {
    const p = filtros();
    p.set("orden", campo);
    p.set("dir", dir);
    return `/admin/visitas?${p.toString()}`;
  };

  const placas = await urlsFirmadas(supabase, (data ?? []).flatMap((v) => [v.foto_placa, v.foto_ine]));

  return (
    <>
      <Titulo>Bitácora de visitas</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Registro completo de entradas y salidas. El vigilante ve las visitas que están por entrar o dentro del condominio y, en su bitácora, los ingresos de los últimos 7 días; el historial completo queda aquí.</p>
      <form action="/admin/visitas" className="mb-4 flex flex-wrap items-center gap-2">
        {/* Filtrar conserva el orden elegido en los encabezados (van juntos para no mover la rejilla del celular). */}
        {[...conOrden(new URLSearchParams(), CAMPOS_ORDEN, orden, "fecha")].map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <input name="q" type="search" defaultValue={q} placeholder="Visitante, unidad o código" aria-label="Buscar por visitante, unidad o código" className={`${filtro} w-64 max-w-full`} />
        <label className="text-sm font-semibold">
          Desde
          <input name="desde" type="date" defaultValue={desde} className={`${filtro} ml-2`} />
        </label>
        <label className="text-sm font-semibold">
          Hasta
          <input name="hasta" type="date" defaultValue={hasta} className={`${filtro} ml-2`} />
        </label>
        <select name="tipo" defaultValue={tipo} aria-label="Tipo" className={filtro}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPO).map(([valor, nombre]) => (
            <option key={valor} value={valor}>
              {nombre}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={estado} aria-label="Estado" className={filtro}>
          <option value="">Todos los estados</option>
          {Object.keys(TONO).map((valor) => (
            <option key={valor} value={valor}>
              {valor[0].toUpperCase() + valor.slice(1)}
            </option>
          ))}
        </select>
        <button className={botonSecundario}>Filtrar</button>
      </form>
      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" role="status">
        <span className="font-semibold">{total ? `Mostrando ${primera}–${ultima} de ${total} visitas` : "0 visitas"}</span>
        {hayFiltro && (
          <Link href="/admin/visitas" className="inline-flex min-h-11 items-center font-semibold underline">
            Quitar filtros
          </Link>
        )}
      </p>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de la bitácora (arriba)" className="mb-3" />
      <Tabla
        columnas={["Visitante", "Unidad", "Tipo", "Fecha", "Código", "Estado", "Ingreso", "Salida", "Permanencia", "Placa", "INE"]}
        orden={{ campos: ["visitante", "unidad", "tipo", "fecha", "codigo", "estado", "ingreso", "salida", null, null, null], actual: orden, direcciones: CAMPOS_ORDEN, enlace: enlaceOrden }}
        vacio={hayFiltro ? "Ninguna visita coincide con los filtros." : "Aún no hay visitas."}>
        {(data ?? []).map((v) => (
          <tr key={v.id}>
            <FilaCorta titulo={v.visitante} detalle={`Unidad ${v.unidad ?? "—"} · ${fechaCorta(`${v.fecha}T12:00:00`)}`} estado={<Etiqueta tono={TONO[v.estado]}>{v.estado}</Etiqueta>} />
            <td className={`${celda} font-extrabold`}>{v.visitante}</td>
            <td className={celda}>{v.unidad ?? "—"}</td>
            <td className={celda}>{TIPO[v.tipo]}</td>
            <td className={celda}>{fechaCorta(`${v.fecha}T12:00:00`)}</td>
            <td className={`${celda} font-mono`}>{v.codigo}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[v.estado]}>{v.estado}</Etiqueta>
              {v.interfon_regla_id && <span className="block text-xs text-mute">{POR_REGLA}</span>}
              {v.estado === "vencida" && v.cierre_comentario && <span className="block text-xs text-mute">{v.cierre_comentario}</span>}
            </td>
            <td className={celda}>{v.ingreso_en ? fechaHora(v.ingreso_en) : "—"}</td>
            <td className={celda}><div>{v.salida_en ? (v.salida_automatica ? <span className="text-xs text-mute">{v.cierre_comentario ?? "Cierre automático"}</span> : <>{fechaHora(v.salida_en)}{v.salida_por_residente && <span className="block text-xs text-mute">Confirmada por el residente</span>}</>) : v.ingreso_en ? <span className="text-xs text-mute">{v.sigue_dentro_en ? `Sigue dentro, según el residente (${fechaHora(v.sigue_dentro_en)})` : "Sin salida registrada"}</span> : "—"}</div></td>
            <td className={celda}>{v.ingreso_en && v.salida_en && !v.salida_automatica ? permanencia(v.ingreso_en, v.salida_en) : "—"}</td>
            <td className={celda}>{placas.get(v.foto_placa ?? "") ? <Miniatura url={placas.get(v.foto_placa ?? "")} alt={`Placa de ${v.visitante}`} /> : "—"}</td>
            <td className={celda}>{placas.get(v.foto_ine ?? "") ? <Miniatura url={placas.get(v.foto_ine ?? "")} alt={`INE de ${v.visitante}`} /> : "—"}</td>
          </tr>
        ))}
      </Tabla>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de la bitácora" className="mt-4" />
    </>
  );
}
