import * as React from "react";
import { Inbox, TriangleAlert } from "lucide-react";
import { cn } from "./cn";
import { Button } from "./button";

/** Bloque gris que imita la forma del contenido mientras carga. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-border", className)} />;
}

/** Esqueleto de tabla con el aviso para lectores de pantalla. */
export function LoadingState({ filas = 5, etiqueta = "Cargando información" }: { filas?: number; etiqueta?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{etiqueta}</span>
      <Skeleton className="h-8 w-1/3" />
      {Array.from({ length: filas }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

interface EmptyStateProps {
  titulo: string;
  descripcion?: string;
  /** Normalmente un Button para crear el primer registro. */
  accion?: React.ReactNode;
  icono?: React.ReactNode;
}

/** Pantalla vacía: qué es y cómo empezar. */
export function EmptyState({ titulo, descripcion, accion, icono }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <span className="text-muted-foreground" aria-hidden="true">
        {icono ?? <Inbox className="size-10" />}
      </span>
      <h3 className="text-base font-semibold text-foreground">{titulo}</h3>
      {descripcion && <p className="max-w-sm text-sm text-muted-foreground">{descripcion}</p>}
      {accion}
    </div>
  );
}

interface ErrorStateProps {
  mensaje: string;
  onReintentar?: () => void;
}

/** Error en palabras simples con botón para reintentar. */
export function ErrorState({ mensaje, onReintentar }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-danger/30 bg-danger/5 px-6 py-10 text-center">
      <TriangleAlert className="size-8 text-danger" aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">{mensaje}</p>
      {onReintentar && (
        <Button variant="secondary" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
