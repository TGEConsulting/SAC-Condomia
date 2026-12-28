import * as React from "react";
import { cn } from "./cn";

type Variante = "primary" | "accent" | "secondary" | "ghost" | "danger";
type Tamano = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
  "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 touch-manipulation";

const variantes: Record<Variante, string> = {
  /** Acción principal: uno por pantalla. */
  primary: "bg-primary text-primary-foreground hover:opacity-90",
  /** Verde para aprobar o confirmar, con texto blanco. */
  accent: "bg-accent text-accent-foreground hover:opacity-90",
  secondary: "border border-border bg-card text-foreground hover:bg-primary-soft",
  ghost: "text-foreground hover:bg-primary-soft",
  danger: "bg-danger text-white hover:opacity-90",
};

const tamanos: Record<Tamano, string> = {
  sm: "h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-6 text-base",
  icon: "size-11",
};

/**
 * Clases de botón de TGE UI, para un enlace (Link) o un botón que ya existe (BotonEnvio, BotonConfirmar).
 * En TGE UI esto lo hace class-variance-authority; aquí es una función simple con las mismas opciones.
 */
export function buttonVariants({ variant = "primary", size = "md" }: { variant?: Variante; size?: Tamano } = {}) {
  return cn(base, variantes[variant], tamanos[size]);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variante;
  size?: Tamano;
}

/** Botón de TGE UI. Para un enlace con forma de botón: <Link className={buttonVariants()} />. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, type, ...props }, ref) => (
  <button ref={ref} type={type ?? "button"} className={cn(buttonVariants({ variant, size }), className)} {...props} />
));
Button.displayName = "Button";
