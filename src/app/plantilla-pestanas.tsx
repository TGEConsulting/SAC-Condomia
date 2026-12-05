import { ViewTransition } from "react";

const DESLIZAR = { "pestana-siguiente": "pestana-siguiente", "pestana-anterior": "pestana-anterior", default: "none" };

/**
 * Envuelve cada pantalla de un rol para que, al cambiar de pestaña (deslizando con el dedo o tocando la barra),
 * la pantalla que sale y la que entra se deslicen juntas. La animación está en globals.css.
 */
export function PlantillaPestanas({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <ViewTransition enter={DESLIZAR} exit={DESLIZAR} default="none">
      <div className={className}>{children}</div>
    </ViewTransition>
  );
}
