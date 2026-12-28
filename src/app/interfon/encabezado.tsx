import { Enlace as Link } from "@/app/enlace";
import { ArrowLeft } from "lucide-react";

/**
 * Encabezado de las pantallas del interfón que no son el chat (llamadas, reglas, una llamada): mismo azul y misma flecha
 * que la barra del chat, para que siempre haya cómo volver.
 */
export function EncabezadoInterfon({ volver, etiquetaVolver, titulo, subtitulo }: { volver: string; etiquetaVolver: string; titulo: string; subtitulo?: string }) {
  return (
    <header className="-mx-1 flex items-center gap-2 rounded-2xl bg-marca-fija px-2 py-2 text-white">
      <Link
        href={volver}
        aria-label={`Regresar a ${etiquetaVolver}`}
        className="flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full active:bg-white/15 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue"
      >
        <ArrowLeft size={22} aria-hidden />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl leading-tight text-white">{titulo}</h1>
        {subtitulo && <p className="truncate text-sm text-white/80">{subtitulo}</p>}
      </div>
    </header>
  );
}
