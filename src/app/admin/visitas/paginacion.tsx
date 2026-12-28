import { Enlace as Link } from "@/app/enlace";
import { botonSecundario } from "../ui";

/**
 * Controles «Anterior · Página n de m · Siguiente» para las listas que paginan en el servidor.
 * Va en un solo renglón (sin flex-wrap) para que en celular no se parta en tres.
 */
export function Paginacion({ pagina, paginas, enlace, etiqueta, className = "" }: { pagina: number; paginas: number; enlace: (n: number) => string; etiqueta: string; className?: string }) {
  if (paginas <= 1) return null;
  const boton = `${botonSecundario} inline-flex items-center justify-center`;
  return (
    <nav aria-label={etiqueta} className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 ${className}`}>
      {pagina > 1 ? (
        <Link href={enlace(Math.min(pagina, paginas + 1) - 1)} className={`${boton} justify-self-start`}>
          Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="text-center text-sm font-semibold">
        Página {pagina} de {paginas}
      </span>
      {pagina < paginas ? (
        <Link href={enlace(pagina + 1)} className={`${boton} justify-self-end`}>
          Siguiente
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
