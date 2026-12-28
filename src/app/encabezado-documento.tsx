/**
 * Encabezado común de lo que se imprime o se guarda en PDF: logo y nombre del condominio, título del documento y una
 * franja con los colores de la marca. `derecha` es para lo que identifica al documento (folio, unidad, código QR).
 */
export function EncabezadoDocumento({ condominio, titulo, nota, derecha, nivel: Nivel = "h1", className = "" }: { condominio: { nombre: string; logo_url: string | null }; titulo: React.ReactNode; nota?: React.ReactNode; derecha?: React.ReactNode; nivel?: "h1" | "h2" | "p"; className?: string }) {
  return (
    <header className={`mb-5 break-inside-avoid ${className}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3 sm:flex-nowrap print:flex-nowrap">
        {condominio.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={condominio.logo_url} alt="" className="max-h-16 max-w-[36%] shrink-0 rounded bg-white object-contain sm:max-w-[180px]" />
        )}
        <div className="min-w-0 flex-1 basis-1/2">
          <p className="text-lg font-extrabold leading-tight sm:text-xl">{condominio.nombre}</p>
          <Nivel className="text-base font-extrabold leading-snug text-blue">{titulo}</Nivel>
          {nota && <p className="text-sm text-mute">{nota}</p>}
        </div>
        {derecha && <div className="ml-auto shrink-0 text-right">{derecha}</div>}
      </div>
      <div aria-hidden className="franja-marca" />
    </header>
  );
}
