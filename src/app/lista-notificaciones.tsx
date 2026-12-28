import { Enlace as Link } from "@/app/enlace";
import { Renglon, Renglones } from "@/app/renglon";

export type Notificacion = { id: string; titulo: string; cuerpo: string | null; url: string | null; leida_en: string | null; creado_en: string };

const cuando = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

/** Notificaciones de cualquier rol: un renglón por aviso; al tocarlo se lee completo. La más reciente sin leer llega abierta. */
export function ListaNotificaciones({ avisos, className }: { avisos: Notificacion[]; className?: string }) {
  const primera = avisos.find((n) => !n.leida_en)?.id;
  return (
    <Renglones className={className}>
      {avisos.map((n) => (
        <Renglon
          key={n.id}
          abierto={n.id === primera}
          titulo={
            <>
              {!n.leida_en && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-orange align-middle" />}
              {!n.leida_en && <span className="sr-only">Sin leer: </span>}
              {n.titulo}
            </>
          }
          detalle={cuando(n.creado_en)}
        >
          {n.cuerpo ? <p className="whitespace-pre-line [overflow-wrap:anywhere]">{n.cuerpo}</p> : !n.url && <p className="text-mute">Sin más detalles.</p>}
          {n.url && (
            <Link href={n.url} aria-label={`Abrir: ${n.titulo}`} className="mt-1 inline-flex min-h-11 min-w-11 touch-manipulation items-center font-semibold underline">
              Abrir
            </Link>
          )}
        </Renglon>
      ))}
    </Renglones>
  );
}
