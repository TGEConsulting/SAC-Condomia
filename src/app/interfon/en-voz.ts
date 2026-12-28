"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Cuántas partes de la pantalla están llamando o hablando. Si entra otra llamada, se avisa sin sonar ni tapar la que está en curso. */
let ocupadas = 0;
const oyentes = new Set<() => void>();
const cambiar = (n: number) => {
  ocupadas += n;
  oyentes.forEach((f) => f());
};
const oir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export function useOcuparVoz(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    cambiar(1);
    return () => cambiar(-1);
  }, [activo]);
}

export const useVozOcupada = () => useSyncExternalStore(oir, () => ocupadas > 0, () => false);
