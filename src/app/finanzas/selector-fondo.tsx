import { FONDOS, NOMBRE_FONDO, USO_FONDO } from "@/lib/fondos";

/** Selector de fondo para gastos e ingresos: automático, uno de los tres fondos o un proyecto (fondo extraordinario). */
export function SelectorFondo({
  proyectos,
  automatico,
  valor = "",
  className,
  name = "fondo",
  etiqueta,
}: {
  proyectos: { id: string; nombre: string }[];
  automatico: string;
  valor?: string;
  className?: string;
  name?: string;
  etiqueta?: string;
}) {
  return (
    <select key={valor} name={name} aria-label={etiqueta} defaultValue={valor} className={className}>
      <option value="">{automatico}</option>
      {FONDOS.map((f) => (
        <option key={f} value={f}>
          {NOMBRE_FONDO[f]} ({USO_FONDO[f].toLowerCase()}){f === "extraordinario" && proyectos.length ? " · sin proyecto" : ""}
        </option>
      ))}
      {proyectos.length > 0 && (
        <optgroup label="Proyectos (cuota extraordinaria)">
          {proyectos.map((p) => (
            <option key={p.id} value={`p:${p.id}`}>
              {p.nombre}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

/** Valor del selector para un registro ya guardado. */
export const valorFondo = (r: { fondo?: string | null; proyecto_id?: string | null }) => (r.proyecto_id ? `p:${r.proyecto_id}` : (r.fondo ?? ""));
