import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "./cn";

/** Rejilla tipo bento: 1 columna en celular, 12 en escritorio. */
export function BentoGrid({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12", className)}>{children}</div>;
}

interface KpiTileProps {
  etiqueta: string;
  valor: string;
  /** Cambio contra el periodo anterior, por ejemplo "+3.2 %". */
  tendencia?: string;
  /** Si subir es bueno (OEE) o malo (no conformidades). */
  direccion?: "sube-bien" | "sube-mal" | "neutral";
  sentido?: "sube" | "baja" | "igual";
  periodo?: string;
  /** Columnas que ocupa en escritorio (de 12). */
  ancho?: 3 | 4 | 6 | 8 | 12;
  alto?: 1 | 2;
  href?: string;
  children?: React.ReactNode;
}

const anchos = { 3: "lg:col-span-3", 4: "lg:col-span-4", 6: "lg:col-span-6", 8: "lg:col-span-8", 12: "lg:col-span-12" };

/** Tarjeta de indicador: cifra, tendencia y periodo; lleva al detalle. */
export function KpiTile({
  etiqueta,
  valor,
  tendencia,
  direccion = "sube-bien",
  sentido = "igual",
  periodo,
  ancho = 3,
  alto = 1,
  href,
  children,
}: KpiTileProps) {
  const bueno =
    sentido === "igual" || direccion === "neutral"
      ? null
      : (sentido === "sube") === (direccion === "sube-bien");
  const Flecha = sentido === "sube" ? ArrowUpRight : sentido === "baja" ? ArrowDownRight : Minus;
  const Envoltura = href ? "a" : "div";
  return (
    <Envoltura
      {...(href ? { href } : {})}
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-sm md:col-span-3",
        anchos[ancho],
        alto === 2 && "lg:row-span-2",
        href && "transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring",
      )}
    >
      <span className="text-sm font-medium text-muted-foreground">{etiqueta}</span>
      <span className="text-3xl font-bold tabular-nums text-foreground">{valor}</span>
      {(tendencia || periodo) && (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {tendencia && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium",
                bueno === true && "text-success",
                bueno === false && "text-danger",
              )}
            >
              <Flecha className="size-3.5" aria-hidden="true" />
              {tendencia}
            </span>
          )}
          {periodo && <span>{periodo}</span>}
        </span>
      )}
      {children}
    </Envoltura>
  );
}
