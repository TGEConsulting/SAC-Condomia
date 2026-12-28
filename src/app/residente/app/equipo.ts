"use client";

import { useSyncExternalStore } from "react";
import { appCelular } from "../app-celular";

/** `app`: dentro de la app de Condomia. `android`: un navegador, o Condomia abierta desde su ícono, en un celular Android. */
export type Equipo = "app" | "android" | "apple" | "otro";

function equipo(): Equipo {
  if (appCelular()) return "app";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "apple";
  return /Android/i.test(ua) ? "android" : "otro";
}

const sinCambios = () => () => {};

/** null mientras la página viene del servidor, que no sabe en qué equipo se va a ver. */
export const useEquipo = () => useSyncExternalStore(sinCambios, equipo, () => null);
