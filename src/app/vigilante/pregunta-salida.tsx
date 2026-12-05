"use client";

import { useSyncExternalStore } from "react";
import { BotonEnvio } from "@/app/admin/componentes";
import { registrarSalida } from "./acciones";

export type VisitaDentro = { id: string; visitante: string; unidad: string | null; entro: string };

const CLAVE = "sac-visita-sigue-dentro";
const POSPONER_MS = 2 * 60 * 60 * 1000; // «Sigue dentro» vuelve a preguntar en 2 horas
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => oyentes.delete(f);
};
const leer = () => localStorage.getItem(CLAVE) ?? "{}";

function posponer(id: string) {
  let mapa: Record<string, number> = {};
  try {
    mapa = JSON.parse(leer());
  } catch {}
  const ahora = Date.now();
  for (const k of Object.keys(mapa)) if (mapa[k] < ahora) delete mapa[k];
  mapa[id] = ahora + POSPONER_MS;
  localStorage.setItem(CLAVE, JSON.stringify(mapa));
  oyentes.forEach((f) => f());
}

/** Pregunta a la caseta si ya salieron las visitas que llevan varias horas dentro, para cerrar su registro. */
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
          <p className="font-extrabold">¿Ya salió {v.visitante}?</p>
          <p className="text-sm">
            Unidad {v.unidad ?? "—"} · entró {v.entro}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <form action={registrarSalida.bind(null, v.id)}>
              <input type="hidden" name="volver" value="/vigilante" />
              <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]" pendiente="Registrando…">Sí, ya salió</BotonEnvio>
            </form>
            <button type="button" onClick={() => posponer(v.id)} className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold">
              Sigue dentro
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
