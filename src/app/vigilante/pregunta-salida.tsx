"use client";

import { useSyncExternalStore } from "react";
import { BotonConfirmar } from "@/app/admin/componentes";
import { registrarSalida } from "./acciones";

export type VisitaDentro = { id: string; visitante: string; unidad: string | null; entro: string };

const CLAVE = "sac-visita-sigue-dentro";
const POSPONER_MS = 2 * 60 * 60 * 1000; // «Sigue dentro» vuelve a preguntar en 2 horas
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => oyentes.delete(f);
};
// Sin almacenamiento (modo privado o bloqueado) se pregunta siempre, en vez de romper la pantalla de Inicio.
let enMemoria = "{}";
const leer = () => {
  try {
    return localStorage.getItem(CLAVE) ?? "{}";
  } catch {
    return enMemoria;
  }
};

function posponer(id: string) {
  let mapa: Record<string, number> = {};
  try {
    mapa = JSON.parse(leer());
  } catch {}
  const ahora = Date.now();
  for (const k of Object.keys(mapa)) if (mapa[k] < ahora) delete mapa[k];
  mapa[id] = ahora + POSPONER_MS;
  enMemoria = JSON.stringify(mapa);
  try {
    localStorage.setItem(CLAVE, enMemoria);
  } catch {}
  oyentes.forEach((f) => f());
}

/**
 * Pregunta a la caseta si ya salieron las visitas que llevan varias horas dentro, para cerrar su registro.
 * Va debajo de los botones de Inicio: aparece después de cargar la pantalla y no debe moverlos de lugar.
 */
export function PreguntaSalida({ visitas }: { visitas: VisitaDentro[] }) {
  const guardado = useSyncExternalStore(suscribir, leer, () => null);
  if (guardado === null) return null; // hasta leer lo pospuesto en este teléfono
  let pospuestas: Record<string, number> = {};
  try {
    pospuestas = JSON.parse(guardado);
  } catch {}
  // eslint-disable-next-line react-hooks/purity
  const ahora = Date.now();
  const lista = visitas.filter((v) => !(pospuestas[v.id] > ahora)).slice(0, 3);
  if (!lista.length) return null;
  return (
    <section aria-label="Visitas que siguen dentro" className="space-y-2">
      {lista.map((v) => (
        <div key={v.id} className="space-y-2 border-2 border-navy bg-amber-soft p-3">
          <p className="break-words font-extrabold">¿Ya salió {v.visitante}?</p>
          <p className="text-sm">
            Unidad {v.unidad ?? "—"} · entró {v.entro}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <form action={registrarSalida.bind(null, v.id)}>
              <input type="hidden" name="volver" value="/vigilante" />
              <BotonConfirmar mensaje={`¿Registrar la salida de ${v.visitante}?`} etiqueta={`Sí, ya salió ${v.visitante}`} className="min-h-12 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija">
                Sí, ya salió
              </BotonConfirmar>
            </form>
            <button type="button" onClick={() => posponer(v.id)} aria-label={`${v.visitante} sigue dentro`} className="min-h-12 w-full touch-manipulation border-2 border-mute bg-surface font-extrabold">
              Sigue dentro
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
