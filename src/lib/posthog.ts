import { hoyISO } from "./fechas";
import { EVENTO_USO, GRUPOS_USO, PANTALLAS, type GrupoUso } from "./uso";
import { moduloActivo } from "./modulos";

/**
 * PostHog, en su nube de la Unión Europea (ahí los proyectos nuevos no guardan la IP). Tres variables, solo en Vercel:
 * - POSTHOG_TOKEN: llave del proyecto (phc_…). Solo sirve para mandar; va al navegador.
 * - POSTHOG_API_KEY: llave personal (phx_…) con permiso de solo lectura de consultas. SECRETA: nunca sale del servidor.
 * - POSTHOG_PROJECT_ID: número del proyecto.
 * Sin ellas la aplicación funciona igual y no se registra nada.
 */
const RECIBE = "https://eu.i.posthog.com/i/v0/e/";
const CONSULTA = "https://eu.posthog.com/api/projects";

/** A dónde manda el navegador, o null si falta la llave o el condominio tiene apagado el módulo. */
export function registroUso(modulos: Record<string, boolean> | null | undefined) {
  const llave = process.env.POSTHOG_TOKEN;
  return llave && moduloActivo(modulos, "uso") ? { llave, destino: RECIBE } : null;
}

export type Uso = {
  vistas: number;
  /** Pantallas abiertas desde un celular. */
  celular: number;
  /** Un renglón por día del periodo, también los días sin uso. */
  dias: { dia: string; vistas: number }[];
  grupos: { grupo: GrupoUso; nombre: string; aparatos: number; vistas: number; pantallas: { nombre: string; vistas: number }[] }[];
};
export type FallaUso = "sin-llaves" | "llave" | "limite" | "sin-respuesta";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const siguienteMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 7);
};

/**
 * Uso de UN condominio en un mes (AAAA-MM). No revisa permisos: llamarla solo después de comprobar que quien pide es el
 * Presidente de ese condominio, con el id que da su sesión y nunca uno que venga del navegador.
 */
export async function leerUso(condominioId: string, mes: string): Promise<{ uso: Uso } | { falla: FallaUso }> {
  const { POSTHOG_API_KEY: llave, POSTHOG_PROJECT_ID: proyecto } = process.env;
  if (!process.env.POSTHOG_TOKEN || !llave || !proyecto) return { falla: "sin-llaves" };
  if (!UUID.test(condominioId) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error("Condominio o mes inválido");

  // El mes empieza a medianoche de la Ciudad de México (UTC-6 todo el año).
  const donde = `event = '${EVENTO_USO}' and properties.condominio = '${condominioId}' and timestamp >= toDateTime('${mes}-01 06:00:00', 'UTC') and timestamp < toDateTime('${siguienteMes(mes)}-01 06:00:00', 'UTC')`;
  const consultar = async (nombre: string, query: string): Promise<unknown[][]> => {
    const r = await fetch(`${CONSULTA}/${encodeURIComponent(proyecto)}/query/`, {
      method: "POST",
      headers: { authorization: `Bearer ${llave}`, "content-type": "application/json" },
      body: JSON.stringify({ name: `condomia uso ${nombre}`, query: { kind: "HogQLQuery", query } }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const { results } = (await r.json()) as { results?: unknown[][] };
    if (!Array.isArray(results)) throw new Error("sin resultados");
    return results;
  };

  try {
    const [porGrupo, porDia, porPantalla] = await Promise.all([
      consultar("grupos", `select properties.grupo, uniq(distinct_id), count(), countIf(properties.medio = 'celular') from events where ${donde} group by properties.grupo limit 20`),
      consultar("dias", `select toString(toDate(toTimeZone(timestamp, 'America/Mexico_City'))) as dia, count() from events where ${donde} group by dia order by dia limit 40`),
      consultar("pantallas", `select properties.grupo, properties.pantalla, count() as n from events where ${donde} group by properties.grupo, properties.pantalla order by n desc limit 500`),
    ]);
    const n = (v: unknown) => Number(v) || 0;
    // La llave del proyecto es pública: lo que no sea de la lista se ignora.
    const grupos = (Object.keys(GRUPOS_USO) as GrupoUso[])
      .map((grupo) => {
        const f = porGrupo.find((x) => x[0] === grupo);
        const pantallas = porPantalla.filter((x) => x[0] === grupo && Object.hasOwn(PANTALLAS, String(x[1]))).map((x) => ({ nombre: PANTALLAS[String(x[1])], vistas: n(x[2]) }));
        return { grupo, nombre: GRUPOS_USO[grupo], aparatos: n(f?.[1]), vistas: n(f?.[2]), celular: n(f?.[3]), pantallas };
      })
      .filter((g) => g.vistas > 0);
    const cuenta = new Map(porDia.map((x) => [String(x[0]).slice(0, 10), n(x[1])]));
    const hoy = hoyISO();
    const [a, m] = mes.split("-").map(Number);
    const ultimo = mes === hoy.slice(0, 7) ? Number(hoy.slice(8, 10)) : new Date(Date.UTC(a, m, 0)).getUTCDate();
    const dias = Array.from({ length: ultimo }, (_, i) => {
      const dia = `${mes}-${String(i + 1).padStart(2, "0")}`;
      return { dia, vistas: cuenta.get(dia) ?? 0 };
    });
    const suma = (campo: "vistas" | "celular") => grupos.reduce((s, g) => s + g[campo], 0);
    return { uso: { vistas: suma("vistas"), celular: suma("celular"), dias, grupos } };
  } catch (e) {
    const motivo = e instanceof Error ? e.message : "";
    console.error("PostHog no contestó las estadísticas de uso:", motivo);
    return { falla: ["401", "403", "404"].includes(motivo) ? "llave" : motivo === "429" ? "limite" : "sin-respuesta" };
  }
}
