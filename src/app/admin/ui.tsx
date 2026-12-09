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
  "min-h-11 border-2 border-navy bg-green px-6 font-extrabold text-[#132c4b] shadow-[4px_4px_0_var(--navy)] touch-manipulation active:translate-y-px active:brightness-95";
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
