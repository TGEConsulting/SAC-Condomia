"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Cada intento es una llamada nueva: quien cerró o vio la primera vuelve a enterarse si la caseta insiste. */
export const claveDe = (l: { id: string; intentos: number }) => `${l.id}/${l.intentos}`;

let clave: string | null = null;
const oyentes = new Set<() => void>();
const poner = (c: string | null) => {
  clave = c;
  oyentes.forEach((f) => f());
};
const oir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

/** El intento que ya se responde desde su propia pantalla: para ese no hace falta la hoja ni el timbre. */
export const useEnPantalla = () => useSyncExternalStore(oir, () => clave, () => null);

/** Lo declara la pantalla de la llamada. Si la caseta insiste después, el intento es otro y sí vuelve a sonar. */
export function EnPantalla({ id, intentos }: { id: string; intentos: number }) {
  const [vista] = useState(() => claveDe({ id, intentos })); // el intento con el que se abrió, aunque la pantalla se actualice
  useEffect(() => {
    poner(vista);
    return () => poner(null);
  }, [vista]);
  return null;
}
