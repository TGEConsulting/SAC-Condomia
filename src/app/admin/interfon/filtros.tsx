import { Enlace as Link } from "@/app/enlace";
import type { contextoAdmin } from "@/lib/contexto";
import { botonSecundario } from "../ui";

type Supa = Awaited<ReturnType<typeof contextoAdmin>>["supabase"];

/** Filtros de la bitácora del interfón, leídos de la dirección (?casa=&desde=&hasta=). */
export type FiltrosInterfon = { casa: string; desde: string; hasta: string };

const esFecha = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export function leerFiltros(sp: { casa?: string; desde?: string; hasta?: string }): FiltrosInterfon {
  let desde = esFecha(sp.desde);
  let hasta = esFecha(sp.hasta);
  if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];
  return { casa: (sp.casa ?? "").trim().slice(0, 20), desde, hasta };
}

export const hayFiltro = (f: FiltrosInterfon) => !!(f.casa || f.desde || f.hasta);

/** Límites del rango en hora de México (UTC−6 todo el año desde 2022). */
export const inicioDia = (d: string) => `${d}T00:00:00-06:00`;
export const finDia = (d: string) => `${d}T23:59:59.999-06:00`;

/** Casa escrita tal cual, sin distinguir mayúsculas; % y _ no son comodines. */
export const patronCasa = (casa: string) => casa.replace(/[\\%_]/g, (c) => `\\${c}`);
export const mismaCasa = (unidad: string, casa: string) => unidad.trim().toLowerCase() === casa.toLowerCase();

/** Arma la dirección con los filtros y lo demás que se pase (páginas). */
export function conFiltros(base: string, f: FiltrosInterfon, extra: Record<string, string | number | undefined> = {}) {
  const sp = new URLSearchParams();
  if (f.casa) sp.set("casa", f.casa);
  if (f.desde) sp.set("desde", f.desde);
  if (f.hasta) sp.set("hasta", f.hasta);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== "" && v !== 1) sp.set(k, String(v));
  const cadena = sp.toString();
  return `${base}${cadena ? `?${cadena}` : ""}`;
}

const filtro = "min-h-11 border-2 border-navy bg-bg px-2";

/** Formulario GET: casa (opcional) y rango de fechas. */
export function FormFiltros({ accion, f, conCasa = true }: { accion: string; f: FiltrosInterfon; conCasa?: boolean }) {
  return (
    <form action={accion} className="mb-4 flex flex-wrap items-end gap-2">
      {conCasa && (
        <label className="text-sm font-semibold">
          Casa
          <input name="casa" type="search" defaultValue={f.casa} maxLength={20} placeholder="Ej. 12 o A-3" className={`${filtro} mt-1 block w-32`} />
        </label>
      )}
      <label className="text-sm font-semibold">
        Desde
        <input name="desde" type="date" defaultValue={f.desde} className={`${filtro} mt-1 block`} />
      </label>
      <label className="text-sm font-semibold">
        Hasta
        <input name="hasta" type="date" defaultValue={f.hasta} className={`${filtro} mt-1 block`} />
      </label>
      <button className={botonSecundario}>Filtrar</button>
      {(conCasa ? hayFiltro(f) : !!(f.desde || f.hasta)) && (
        <Link href={accion} className="inline-flex min-h-11 items-center font-semibold underline">
          Quitar filtros
        </Link>
      )}
    </form>
  );
}

const esCorreo = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/**
 * Nombre visible de una persona. El perfil puede traer el correo como nombre: entonces se busca el nombre
 * en el directorio de la casa (contactos_unidad) y el correo queda solo como último recurso.
 */
export async function resolverNombres(supabase: Supa, condominioId: string, valores: (string | null | undefined)[]) {
  const correos = [...new Set(valores.map((v) => v?.trim() ?? "").filter(esCorreo))];
  const porCorreo = new Map<string, string>();
  if (correos.length) {
    const buscar = [...new Set([...correos, ...correos.map((c) => c.toLowerCase())])];
    const { data } = await supabase.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condominioId).in("correo", buscar);
    for (const c of (data ?? []) as { nombre: string | null; correo: string | null }[]) {
      const nombre = c.nombre?.trim();
      if (nombre && c.correo && !esCorreo(nombre)) porCorreo.set(c.correo.trim().toLowerCase(), nombre);
    }
  }
  return (v: string | null | undefined) => {
    const t = v?.trim();
    if (!t) return "Sin nombre";
    return esCorreo(t) ? (porCorreo.get(t.toLowerCase()) ?? t) : t;
  };
}
