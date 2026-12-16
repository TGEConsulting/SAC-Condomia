/**
 * Orden por columna de las tablas de administración. El orden viaja en la dirección (?orden=campo&dir=asc|desc)
 * para que sobreviva a la paginación, a recargar y a compartir el enlace. Cada tabla declara qué campos se
 * pueden ordenar y su dirección inicial (por ejemplo, fechas y montos de mayor a menor).
 */

export type Direccion = "asc" | "desc";

/** Campos que se pueden ordenar y la dirección con que empieza cada uno al tocar su encabezado. */
export type CamposOrden<C extends string> = Record<C, Direccion>;

export type Orden<C extends string = string> = { campo: C; dir: Direccion };

/** Lee ?orden= y ?dir=. Un campo desconocido regresa al de por defecto; sin ?dir= se usa la dirección inicial del campo. */
export function leerOrden<C extends string>(campos: CamposOrden<C>, orden: string | undefined, dir: string | undefined, porDefecto: NoInfer<C>): Orden<C> {
  const campo = orden && Object.prototype.hasOwnProperty.call(campos, orden) ? (orden as C) : porDefecto;
  return { campo, dir: dir === "asc" || dir === "desc" ? dir : campos[campo] };
}

/** Dirección a la que lleva el encabezado de `campo`: si ya es la columna activa se invierte; si no, la inicial del campo. */
export function siguienteDireccion<C extends string>(campos: CamposOrden<C>, actual: Orden<C>, campo: C): Direccion {
  if (actual.campo === campo) return actual.dir === "asc" ? "desc" : "asc";
  return campos[campo];
}

/** Agrega orden y dir a unos parámetros de dirección, omitiendo los que coinciden con el orden por defecto. */
export function conOrden<C extends string>(params: URLSearchParams, campos: CamposOrden<C>, orden: Orden<C>, porDefecto: NoInfer<C>) {
  if (orden.campo !== porDefecto || orden.dir !== campos[orden.campo]) {
    params.set("orden", orden.campo);
    params.set("dir", orden.dir);
  }
  return params;
}

type Valor = string | number | null | undefined;

const comparador = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/**
 * Ordena una lista ya cargada. Los textos se comparan en español y con números naturales (unidad 2 antes que 10);
 * los vacíos van siempre al final. El orden es estable: los empates conservan el orden en que llegaron.
 */
export function ordenarLista<T>(lista: T[], valor: (x: T) => Valor, dir: Direccion): T[] {
  const signo = dir === "asc" ? 1 : -1;
  return [...lista].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    const vaciaA = va === null || va === undefined || va === "";
    const vaciaB = vb === null || vb === undefined || vb === "";
    if (vaciaA || vaciaB) return vaciaA === vaciaB ? 0 : vaciaA ? 1 : -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * signo;
    return comparador.compare(String(va), String(vb)) * signo;
  });
}
