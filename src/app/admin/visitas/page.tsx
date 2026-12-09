import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { botonSecundario, celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };
const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

function permanencia(entrada: string, salida: string) {
  const min = Math.max(0, Math.round((Date.parse(salida) - Date.parse(entrada)) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

const POR_PAGINA = 50;
const esFecha = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const filtro = "min-h-11 border-2 border-navy bg-bg px-2";

export default async function Visitas({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; tipo?: string; estado?: string; q?: string; pagina?: string }> }) {
  const sp = await searchParams;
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
  // El segundo criterio mantiene estable el orden entre visitas del mismo día, para que ninguna se salte al cambiar de página.
  const { data, count } = await consulta
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);

  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const primera = total ? (pagina - 1) * POR_PAGINA + 1 : 0;
  const ultima = Math.min(pagina * POR_PAGINA, total);
  const hayFiltro = !!(desde || hasta || tipo || estado || q);
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (desde) p.set("desde", desde);
    if (hasta) p.set("hasta", hasta);
    if (tipo) p.set("tipo", tipo);
    if (estado) p.set("estado", estado);
    if (q) p.set("q", q);
    if (n > 1) p.set("pagina", String(n));
    const cadena = p.toString();
    return cadena ? `/admin/visitas?${cadena}` : "/admin/visitas";
  };

  const placas = await urlsFirmadas(supabase, (data ?? []).flatMap((v) => [v.foto_placa, v.foto_ine]));

  return (
    <>
      <Titulo>Bitácora de visitas</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Registro completo de entradas y salidas. El vigilante ve las visitas que están por entrar o dentro del condominio y, en su bitácora, los ingresos de los últimos 7 días; el historial completo queda aquí.</p>
      <form action="/admin/visitas" className="mb-4 flex flex-wrap items-center gap-2">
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
          <Link href="/admin/visitas" className="font-semibold underline">
            Quitar filtros
          </Link>
        )}
      </p>
      <Tabla columnas={["Visitante", "Unidad", "Tipo", "Fecha", "Código", "Estado", "Ingreso", "Salida", "Permanencia", "Placa", "INE"]} vacio={hayFiltro ? "Ninguna visita coincide con los filtros." : "Aún no hay visitas."}>
        {(data ?? []).map((v) => (
          <tr key={v.id}>
            <td className={`${celda} font-extrabold`}>{v.visitante}</td>
            <td className={celda}>{v.unidad ?? "—"}</td>
            <td className={celda}>{TIPO[v.tipo]}</td>
            <td className={celda}>{fechaCorta(`${v.fecha}T12:00:00`)}</td>
            <td className={`${celda} font-mono`}>{v.codigo}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[v.estado]}>{v.estado}</Etiqueta>
            </td>
            <td className={celda}>{v.ingreso_en ? fechaHora(v.ingreso_en) : "—"}</td>
            <td className={celda}>{v.salida_en ? (v.salida_automatica ? <span className="text-xs text-mute">Cierre automático</span> : <>{fechaHora(v.salida_en)}{v.salida_por_residente && <span className="block text-xs text-mute">Confirmada por el residente</span>}</>) : v.ingreso_en ? <span className="text-xs text-mute">Sin salida registrada</span> : "—"}</td>
            <td className={celda}>{v.ingreso_en && v.salida_en && !v.salida_automatica ? permanencia(v.ingreso_en, v.salida_en) : "—"}</td>
            <td className={celda}>{placas.get(v.foto_placa ?? "") ? <Miniatura url={placas.get(v.foto_placa ?? "")} alt={`Placa de ${v.visitante}`} /> : "—"}</td>
            <td className={celda}>{placas.get(v.foto_ine ?? "") ? <Miniatura url={placas.get(v.foto_ine ?? "")} alt={`INE de ${v.visitante}`} /> : "—"}</td>
          </tr>
        ))}
      </Tabla>
      {paginas > 1 && (
        <nav aria-label="Páginas de la bitácora" className="mt-4 flex flex-wrap items-center gap-3">
          {pagina > 1 && (
            <Link href={enlace(Math.min(pagina, paginas + 1) - 1)} className={`${botonSecundario} inline-flex items-center`}>
              Anterior
            </Link>
          )}
          <span className="text-sm font-semibold">
            Página {pagina} de {paginas}
          </span>
          {pagina < paginas && (
            <Link href={enlace(pagina + 1)} className={`${botonSecundario} inline-flex items-center`}>
              Siguiente
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
