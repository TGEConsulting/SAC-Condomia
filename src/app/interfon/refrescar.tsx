"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Vuelve a pedir la página cada pocos segundos mientras `activo`, para ver si la llamada ya cambió (otra persona respondió o venció). */
export function Refrescar({ activo, cadaMs = 3000 }: { activo: boolean; cadaMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!activo) return;
    const reloj = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, cadaMs);
    return () => clearInterval(reloj);
  }, [activo, cadaMs, router]);
  return null;
}
