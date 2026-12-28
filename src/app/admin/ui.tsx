import { Enlace as Link } from "@/app/enlace";
import { Suspense } from "react";
import { ArrowUpDown, ChevronDown } from "lucide-react";
import { AvisoEmergente } from "@/app/aviso-emergente";
import { buttonVariants, EmptyState, StatusBadge, type Estado } from "@/components/tge";
import { siguienteDireccion, type CamposOrden, type Direccion, type Orden } from "./orden-tabla";

/** Tono de Etiqueta → estado de StatusBadge (TGE UI): color, icono y texto, nunca solo color. */
const ESTADO_DE_TONO: Record<string, Estado> = {
  verde: "aprobado",
  rojo: "vencido",
  ambar: "pendiente",
  azul: "en-revision",
  gris: "informativo",
};

/** Insignia de estado. Usa StatusBadge de TGE UI; `tono` conserva los nombres de siempre (verde, rojo, ámbar, azul, gris). */
export function Etiqueta({ tono = "gris", children }: { tono?: string; children: React.ReactNode }) {
  // En la base los estados van en minúsculas («aprobado»); en pantalla todos empiezan con mayúscula.
  const texto = typeof children === "string" ? children.charAt(0).toUpperCase() + children.slice(1) : children;
  return <StatusBadge estado={ESTADO_DE_TONO[tono] ?? "informativo"}>{texto}</StatusBadge>;
}

/**
 * Encabezados que ordenan: `campos` va alineado con `columnas` (null en las que no se ordenan) y `enlace`
 * arma la dirección con el campo y la dirección pedidos, conservando los filtros y volviendo a la página 1.
 */
export type OrdenTabla = {
  campos: (string | null)[];
  actual: Orden;
  direcciones: CamposOrden<string>;
  enlace: (campo: string, dir: Direccion) => string;
};

export function Tabla({
  columnas,
  vacio,
  orden,
  children,
}: {
  columnas: string[];
  vacio?: string;
  orden?: OrdenTabla;
  children: React.ReactNode[] | React.ReactNode;
}) {
  const filas = Array.isArray(children) ? children : [children];
  return (
    <div className="overflow-x-auto border-2 border-navy bg-surface">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b-2 border-navy bg-track">
          <tr>
            {columnas.map((c, i) => {
              const campo = orden?.campos[i];
              if (!orden || !campo) {
                return (
                  <th key={c || i} scope="col" className="p-3 font-extrabold">
                    {c}
                  </th>
                );
              }
              const activo = orden.actual.campo === campo;
              const dir = siguienteDireccion(orden.direcciones, orden.actual, campo);
              return (
                <th key={c || i} scope="col" data-etiqueta={c} aria-sort={activo ? (orden.actual.dir === "asc" ? "ascending" : "descending") : undefined} className="px-1.5 py-0 font-extrabold">
                  <Link
                    href={orden.enlace(campo, dir)}
                    scroll={false}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 hover:underline"
                  >
                    {c}
                    {activo ? (
                      <ChevronDown aria-hidden="true" size={14} className={orden.actual.dir === "asc" ? "rotate-180" : ""} />
                    ) : (
                      <ArrowUpDown aria-hidden="true" size={13} className="opacity-60" />
                    )}
                    <span className="sr-only">{`, ordenar ${dir === "asc" ? "de menor a mayor" : "de mayor a menor"}`}</span>
                  </Link>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{filas.length ? filas : null}</tbody>
      </table>
      {!filas.length && (
        <div className="p-4">
          <EmptyState titulo={vacio ?? "Aún no hay registros."} />
        </div>
      )}
    </div>
  );
}

export const celda = "p-3 border-b border-line align-top";
/**
 * Campo, botón principal y botón secundario con las clases de TGE UI (Input y Button de src/components/tge).
 * Se conservan como texto porque cientos de pantallas los combinan con sus propias clases.
 * El campo se escribe aquí y no se importa de field.tsx, que es un componente de cliente.
 */
export const campo =
  "mt-1 w-full min-h-11 rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground " +
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-[invalid=true]:border-danger disabled:opacity-50";
export const botonPrimario = buttonVariants({ variant: "primary" });
export const botonSecundario = buttonVariants({ variant: "secondary" });

export function Titulo({ children }: { children: React.ReactNode }) {
  return <h1 className="titulo-panel mb-6 text-3xl">{children}</h1>;
}

/**
 * Mensaje de resultado que llega en la dirección (?ok=… o ?error=…) tras una acción.
 * Se muestra como aviso emergente común (ver aviso-emergente.tsx), igual en todas las pantallas.
 */
export function Aviso({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <Suspense fallback={null}>
      <AvisoEmergente ok={ok} error={error} />
    </Suspense>
  );
}

/** Enlace de texto dentro de una celda o un párrafo, con objetivo táctil de 44 px. */
export const enlaceTactil = "inline-flex min-h-11 items-center underline";

/** Indicadores (nombre y valor). En teléfono cada uno es un renglón; desde tableta, tarjetas en las columnas que diga `className`. */
export function Datos({ datos, className = "sm:grid-cols-2 lg:grid-cols-4", sombra = true }: { datos: [string, React.ReactNode, string?][]; className?: string; sombra?: boolean }) {
  return (
    <div className={`mb-6 grid gap-2 sm:gap-4 ${className}`}>
      {datos.map(([etiqueta, valor, tono]) => (
        <div key={etiqueta} className={`flex min-h-14 items-center justify-between gap-3 border-2 border-navy bg-surface px-4 py-2 sm:block sm:p-4 ${sombra ? "shadow-[6px_6px_0_var(--navy)]" : ""}`}>
          <p className="text-sm font-semibold text-mute">{etiqueta}</p>
          <p className={`text-right text-xl font-extrabold tabular-nums sm:text-left sm:text-2xl print:text-lg ${tono ?? ""}`}>{valor}</p>
        </div>
      ))}
    </div>
  );
}

/** Corta una lista ya cargada en la página pedida (?pagina=). */
export function paginar<T>(lista: T[], pagina: string | undefined, porPagina = 50) {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(paginas, Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1));
  return { filas: lista.slice((actual - 1) * porPagina, actual * porPagina), pagina: actual, paginas, total: lista.length, primera: lista.length ? (actual - 1) * porPagina + 1 : 0, ultima: Math.min(actual * porPagina, lista.length) };
}

/** Controles de página: anterior, «de tal a tal de N» y siguiente. `enlace` arma la dirección conservando los filtros. */
export function Paginas({ p, enlace, etiqueta, className = "" }: { p: { pagina: number; paginas: number; total: number; primera: number; ultima: number }; enlace: (n: number) => string; etiqueta: string; className?: string }) {
  if (p.paginas <= 1) return null;
  const boton = `${botonSecundario} inline-flex items-center`;
  return (
    <nav aria-label={etiqueta} className={`flex items-center justify-between gap-3 ${className}`}>
      {p.pagina > 1 ? (
        <Link href={enlace(p.pagina - 1)} className={boton}>
          Anterior
        </Link>
      ) : (
        <span aria-hidden="true" className="w-20" />
      )}
      <span className="text-center text-sm font-semibold">
        {p.primera} a {p.ultima} de {p.total}
        <span className="block text-xs font-normal text-mute">
          Página {p.pagina} de {p.paginas}
        </span>
      </span>
      {p.pagina < p.paginas ? (
        <Link href={enlace(p.pagina + 1)} className={boton}>
          Siguiente
        </Link>
      ) : (
        <span aria-hidden="true" className="w-20" />
      )}
    </nav>
  );
}
