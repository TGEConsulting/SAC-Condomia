/**
 * Pantallas de carga con esqueleto: mientras llega la página se dibuja su forma (título, indicadores,
 * tabla o tarjetas) en gris, en lugar de un texto «Cargando…» suelto. El gris late despacio y se queda
 * quieto si el usuario pidió menos movimiento. Los lectores de pantalla oyen solo el texto de `etiqueta`.
 */

/** Mismo bloque que Skeleton de TGE UI (src/components/tge), con alto variable para las barras de la gráfica. */
function Barra({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" style={style} className={`animate-pulse rounded-md bg-border motion-reduce:animate-none ${className}`} />;
}

function Contenedor({ etiqueta, className = "", children }: { etiqueta: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{etiqueta}</span>
      {children}
    </div>
  );
}

function Indicadores({ cuantos = 4 }: { cuantos?: number }) {
  return (
    <div aria-hidden="true" className="mb-6 grid gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {Array.from({ length: cuantos }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center justify-between gap-3 border-2 border-navy bg-surface px-4 py-2 sm:block sm:p-4">
          <Barra className="h-3.5 w-24" />
          <Barra className="h-6 w-28 sm:mt-3" />
        </div>
      ))}
    </div>
  );
}

function TablaGris({ renglones = 6 }: { renglones?: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden border-2 border-navy bg-surface">
      <div className="flex gap-6 border-b-2 border-navy bg-track/60 p-3">
        <Barra className="h-4 w-20" />
        <Barra className="h-4 w-32" />
        <Barra className="hidden h-4 w-24 sm:block" />
        <Barra className="hidden h-4 w-20 md:block" />
      </div>
      {Array.from({ length: renglones }, (_, i) => (
        <div key={i} className="flex items-center gap-6 border-b border-line p-3 last:border-b-0">
          <Barra className="h-4 w-12" />
          <Barra className="h-4 flex-1" />
          <Barra className="hidden h-4 w-24 sm:block" />
          <Barra className="hidden h-6 w-20 md:block" />
        </div>
      ))}
    </div>
  );
}

/** Paneles de administración y contador: título, indicadores, filtros y una tabla. */
export function EsqueletoPanel({ etiqueta = "Cargando la pantalla…" }: { etiqueta?: string }) {
  return (
    <Contenedor etiqueta={etiqueta}>
      <Barra className="mb-6 h-9 w-56" />
      <Indicadores />
      <div aria-hidden="true" className="mb-4 flex flex-wrap gap-2">
        <Barra className="h-11 w-24" />
        <Barra className="h-11 w-24" />
        <Barra className="h-11 w-28" />
      </div>
      <TablaGris />
    </Contenedor>
  );
}

/** Finanzas: indicadores, el bloque de la gráfica y el detalle. */
export function EsqueletoFinanzas({ etiqueta = "Cargando las finanzas…" }: { etiqueta?: string }) {
  return (
    <Contenedor etiqueta={etiqueta}>
      <Barra className="mb-6 h-9 w-48" />
      <Indicadores />
      <div aria-hidden="true" className="mb-6 border-2 border-navy bg-surface p-4">
        <Barra className="mb-4 h-5 w-40" />
        <div className="flex h-40 items-end gap-2 sm:gap-3">
          {[55, 80, 40, 95, 65, 75, 50, 85, 60, 70, 45, 90].map((alto, i) => (
            <Barra key={i} className={`flex-1 rounded-b-none ${i > 5 ? "hidden sm:block" : ""}`} style={{ height: `${alto}%` }} />
          ))}
        </div>
      </div>
      <TablaGris renglones={5} />
    </Contenedor>
  );
}

/** Residente (celular): saludo y tarjetas como las de su inicio. */
export function EsqueletoTarjetas({ etiqueta = "Cargando…" }: { etiqueta?: string }) {
  return (
    <Contenedor etiqueta={etiqueta} className="space-y-4">
      {[3, 2, 2].map((lineas, i) => (
        <div key={i} aria-hidden="true" className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <Barra className="mb-4 h-5 w-40" />
          <div className="space-y-2.5">
            {Array.from({ length: lineas }, (_, j) => (
              <Barra key={j} className={`h-4 ${j === lineas - 1 ? "w-2/3" : "w-full"}`} />
            ))}
          </div>
          {i === 0 && <Barra className="mt-4 h-11 w-full" />}
        </div>
      ))}
    </Contenedor>
  );
}
