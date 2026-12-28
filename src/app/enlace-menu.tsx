"use client";

import { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { Enlace } from "./enlace";

/** Mientras llega la pantalla, el botón tocado parpadea suave. Espera un momento para no destellar si llega enseguida. */
function Cargando() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-current transition-opacity ${pending ? "animate-pulse opacity-15 delay-100 motion-reduce:animate-none" : "opacity-0"}`}
    />
  );
}

/** Enlace de los menús y barras: como `Enlace`, y además avisa que ya se tocó mientras llega la pantalla. */
export function EnlaceMenu({ className = "", children, ...props }: ComponentProps<typeof Enlace>) {
  return (
    <Enlace {...props} className={/(^|\s)relative(\s|$)/.test(className) ? className : `relative ${className}`}>
      {children}
      <Cargando />
    </Enlace>
  );
}
