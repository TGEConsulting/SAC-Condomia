import { Check } from "lucide-react";
import { cn } from "./cn";

export interface Paso {
  titulo: string;
  detalle?: string;
  fecha?: string;
}

interface StatusTimelineProps {
  pasos: Paso[];
  /** Índice del paso en curso (los anteriores se ven completos). */
  actual: number;
  className?: string;
}

/**
 * Seguimiento por pasos de un registro (auditoría, orden, hallazgo),
 * para que el usuario sepa siempre en qué va y qué sigue.
 */
export function StatusTimeline({ pasos, actual, className }: StatusTimelineProps) {
  return (
    <ol className={cn("flex flex-col gap-0", className)}>
      {pasos.map((p, i) => {
        const hecho = i < actual;
        const enCurso = i === actual;
        return (
          <li key={p.titulo} className="relative flex gap-3 pb-6 last:pb-0" aria-current={enCurso ? "step" : undefined}>
            {i < pasos.length - 1 && (
              <span
                aria-hidden="true"
                className={cn("absolute left-3.5 top-8 h-[calc(100%-2rem)] w-0.5", hecho ? "bg-success" : "bg-border")}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                hecho && "border-success bg-success text-white",
                enCurso && "border-primary bg-primary-soft text-foreground",
                !hecho && !enCurso && "border-border bg-card text-muted-foreground",
              )}
            >
              {hecho ? <Check className="size-4" /> : i + 1}
            </span>
            <div className="flex flex-col">
              <span className={cn("text-sm font-medium", enCurso ? "font-extrabold text-foreground" : "text-foreground")}>
                {p.titulo}
                <span className="sr-only">{hecho ? " (completado)" : enCurso ? " (en curso)" : " (pendiente)"}</span>
              </span>
              {p.detalle && <span className="text-sm text-muted-foreground">{p.detalle}</span>}
              {p.fecha && <span className="text-xs text-muted-foreground">{p.fecha}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
