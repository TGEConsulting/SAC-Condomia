"use client";

import * as React from "react";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { cn } from "./cn";

/*
 * Avisos emergentes de TGE UI: abajo a la derecha (en el celular, arriba de la barra inferior), 5 segundos.
 * TGE UI usa la librería sonner; aquí es una versión propia con el mismo uso:
 *   toast.success("Gasto guardado", { action: { label: "Deshacer", onClick } })
 *   toast.error("No se pudo guardar")   ← el error se queda hasta cerrarlo
 * Poner <Toaster /> una vez en la raíz de la app (src/app/layout.tsx).
 */

type Tipo = "success" | "error" | "info";
type Opciones = { duration?: number; action?: { label: string; onClick: () => void } };
type Aviso = { id: number; tipo: Tipo; mensaje: string } & Opciones;

let avisos: Aviso[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());

function agregar(tipo: Tipo, mensaje: string, opciones: Opciones = {}) {
  const id = siguiente++;
  // Se conservan como mucho 3 a la vez: el más viejo sale primero.
  avisos = [...avisos, { id, tipo, mensaje, ...opciones }].slice(-3);
  avisar();
  return id;
}

function quitar(id: number) {
  avisos = avisos.filter((a) => a.id !== id);
  avisar();
}

export const toast = Object.assign((mensaje: string, opciones?: Opciones) => agregar("info", mensaje, opciones), {
  success: (mensaje: string, opciones?: Opciones) => agregar("success", mensaje, opciones),
  error: (mensaje: string, opciones?: Opciones) => agregar("error", mensaje, { duration: Infinity, ...opciones }),
  dismiss: quitar,
});

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};
const leer = () => avisos;
// En el servidor no hay avisos; la lista vacía es siempre la misma para que React no la tome como un cambio.
const VACIA: Aviso[] = [];
const leerServidor = () => VACIA;

const estilo: Record<Tipo, { Icono: typeof Info; franja: string; icono: string }> = {
  success: { Icono: CircleCheck, franja: "bg-success", icono: "text-success" },
  error: { Icono: CircleX, franja: "bg-danger", icono: "text-danger" },
  info: { Icono: Info, franja: "bg-info", icono: "text-info" },
};

function Tarjeta({ aviso }: { aviso: Aviso }) {
  const [pausado, setPausado] = React.useState(false);
  const duracion = aviso.duration ?? 5000;
  React.useEffect(() => {
    if (pausado || !Number.isFinite(duracion)) return;
    const t = setTimeout(() => quitar(aviso.id), duracion);
    return () => clearTimeout(t);
  }, [aviso.id, duracion, pausado]);
  const { Icono, franja, icono } = estilo[aviso.tipo];
  const esError = aviso.tipo === "error";
  return (
    <li
      role={esError ? "alert" : undefined}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
      className="pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 pl-5 text-card-foreground shadow-lg"
    >
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5", franja)} />
      <Icono aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", icono)} />
      <p className={cn("min-w-0 flex-1 self-center text-sm font-medium [overflow-wrap:anywhere]", esError && "text-danger")}>{aviso.mensaje}</p>
      {aviso.action && (
        <button
          type="button"
          onClick={() => {
            aviso.action?.onClick();
            quitar(aviso.id);
          }}
          className="min-h-11 shrink-0 rounded-md px-2 text-sm font-semibold text-foreground underline hover:bg-primary-soft"
        >
          {aviso.action.label}
        </button>
      )}
      <button type="button" onClick={() => quitar(aviso.id)} aria-label="Cerrar aviso" className="-m-1 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-primary-soft">
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

/** Contenedor de los avisos; va una sola vez en la raíz. */
export function Toaster() {
  const lista = React.useSyncExternalStore(suscribir, leer, leerServidor);
  return (
    <section aria-label="Avisos" aria-live="polite" aria-relevant="additions" className="pointer-events-none fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[70] md:inset-x-auto md:bottom-6 md:right-6 md:w-96">
      <ol className="flex flex-col gap-2">
        {lista.map((a) => (
          <Tarjeta key={a.id} aviso={a} />
        ))}
      </ol>
    </section>
  );
}
