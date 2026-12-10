import Link from "next/link";

const TONOS: Record<string, string> = {
  verde: "bg-green-soft",
  rojo: "bg-red-soft text-red",
  ambar: "bg-amber-soft text-amber",
  azul: "bg-blue-soft text-blue",
  gris: "bg-track",
};

export function Etiqueta({ tono = "gris", children }: { tono?: string; children: React.ReactNode }) {
  return <span className={`inline-block rounded-md px-2 py-1 text-sm font-semibold ${TONOS[tono]}`}>{children}</span>;
}

export function Tabla({
  columnas,
  vacio,
  children,
}: {
  columnas: string[];
  vacio?: string;
  children: React.ReactNode[] | React.ReactNode;
}) {
  const filas = Array.isArray(children) ? children : [children];
  return (
    <div className="overflow-x-auto border-2 border-navy bg-surface">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b-2 border-navy bg-track">
          <tr>
            {columnas.map((c) => (
              <th key={c} scope="col" className="p-3 font-extrabold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{filas.length ? filas : null}</tbody>
      </table>
      {!filas.length && <p className="p-6 text-center text-mute">{vacio ?? "Aún no hay registros."}</p>}
    </div>
  );
}

export const celda = "p-3 border-b border-line align-top";
export const campo = "mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3";
export const botonPrimario =
  "min-h-11 border-2 border-navy bg-green px-6 font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)] touch-manipulation active:translate-y-px active:brightness-95";
export const botonSecundario = "min-h-11 border-2 border-navy bg-surface px-3 text-sm font-extrabold touch-manipulation active:translate-y-px active:brightness-95";

export function Titulo({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-6 text-3xl">{children}</h1>;
}

/** Mensaje de resultado que llega en la dirección (?ok=… o ?error=…) tras una acción. */
export function Aviso({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return error ? (
    <p role="alert" className="mb-4 border-2 border-navy bg-red-soft p-3 text-sm font-semibold text-red">
      {error}
    </p>
  ) : (
    <p role="status" className="mb-4 border-2 border-navy bg-green-soft p-3 text-sm font-semibold">
      {ok}
    </p>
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
          <p className={`text-right text-xl font-extrabold tabular-nums sm:text-left sm:text-2xl ${tono ?? ""}`}>{valor}</p>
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
