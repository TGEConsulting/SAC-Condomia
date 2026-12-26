import type { SupabaseClient } from "@supabase/supabase-js";

type Respuesta = { error?: { message?: string; code?: string } | null; status?: number };

/** ¿La lectura falló porque la base no respondió? (sin conexión, saturada, tiempo agotado). No cuenta un rechazo por permisos ni «sin filas». */
const sinRespuesta = (r: Respuesta) =>
  !!r?.error && (!r.status || r.status >= 500 || r.status === 408 || r.status === 429 || r.error.code === "57014" || /^PGRST00/.test(r.error.code ?? ""));

/** Hace que la consulta lance un error, en lugar de devolver «sin datos», cuando la base no respondió. */
function vigilar<T extends object>(consulta: T): T {
  const c = consulta as unknown as { then: PromiseLike<Respuesta>["then"] };
  const original = c.then.bind(consulta) as PromiseLike<Respuesta>["then"];
  c.then = ((bien, mal) =>
    original((r) => {
      if (sinRespuesta(r)) throw new Error(`La base no respondió: ${r.error?.message ?? r.status}`);
      return r;
    }).then(bien, mal)) as typeof c.then;
  return consulta;
}

/**
 * Cliente para pintar pantallas: si una lectura falla, la pantalla muestra «No pudimos cargar esta información» con
 * Reintentar, en lugar de ceros o listas vacías que parecen datos reales. Solo cambia las lecturas (select y funciones);
 * guardar funciona igual. No se usa en las acciones de los formularios, que ya avisan de su propio error.
 */
export function clienteEstricto(cliente: SupabaseClient): SupabaseClient {
  return new Proxy(cliente, {
    get(objeto, clave) {
      if (clave === "from")
        return (tabla: string) => {
          const consulta = objeto.from(tabla);
          const leer = consulta.select.bind(consulta) as (...a: unknown[]) => object;
          (consulta as unknown as { select: unknown }).select = (...a: unknown[]) => vigilar(leer(...a));
          return consulta;
        };
      if (clave === "rpc") return (...a: Parameters<SupabaseClient["rpc"]>) => vigilar(objeto.rpc(...a));
      const valor = Reflect.get(objeto, clave, objeto);
      return typeof valor === "function" ? valor.bind(objeto) : valor;
    },
  });
}
