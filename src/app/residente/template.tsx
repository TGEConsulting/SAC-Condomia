import { ViewTransition } from "react";

const DESLIZAR = { "pestana-siguiente": "pestana-siguiente", "pestana-anterior": "pestana-anterior", default: "none" };

/**
 * Envuelve cada pantalla del residente para que, al cambiar de pestaña (deslizando o tocando la barra),
 * la pantalla que sale y la que entra se deslicen juntas. La animación está en globals.css.
 */
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={DESLIZAR} exit={DESLIZAR} default="none">
      <div className="space-y-4">{children}</div>
    </ViewTransition>
  );
}
