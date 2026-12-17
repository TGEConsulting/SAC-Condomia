import { CircleAlert, CircleCheck, CircleX, Clock, Info } from "lucide-react";
import { cn } from "./cn";

export type Estado = "pendiente" | "en-revision" | "aprobado" | "vencido" | "informativo";

// TGE UI usa el color al 10 % como fondo (bg-warning/10); aquí el fondo suave de cada estado, porque el texto
// de advertencia sobre ese 10 % queda en 4.4:1, abajo del mínimo de 4.5:1. Con el fondo suave pasa 4.6:1.
const estilos: Record<Estado, { texto: string; clase: string; Icono: typeof Info }> = {
  pendiente: { texto: "Pendiente", clase: "bg-warning-soft text-warning", Icono: Clock },
  "en-revision": { texto: "En revisión", clase: "bg-info-soft text-info", Icono: CircleAlert },
  aprobado: { texto: "Aprobado", clase: "bg-success-soft text-success", Icono: CircleCheck },
  vencido: { texto: "Vencido", clase: "bg-danger-soft text-danger", Icono: CircleX },
  informativo: { texto: "Informativo", clase: "bg-muted text-muted-foreground", Icono: Info },
};

interface StatusBadgeProps {
  estado: Estado;
  /** Cambia el texto sin cambiar el color ni el icono. */
  children?: React.ReactNode;
  className?: string;
}

/** Insignia de estado: siempre color + icono + texto, nunca solo color. */
export function StatusBadge({ estado, children, className }: StatusBadgeProps) {
  const { texto, clase, Icono } = estilos[estado];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", clase, className)}>
      <Icono className="size-3.5 shrink-0" aria-hidden="true" />
      {children ?? texto}
    </span>
  );
}
