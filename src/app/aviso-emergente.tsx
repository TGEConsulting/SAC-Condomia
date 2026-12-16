"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, TriangleAlert, X } from "lucide-react";

const DURACION_MS = 6000;

/**
 * Aviso emergente común para confirmar el resultado de una acción (guardar, aprobar, enviar…).
 * Llega en la dirección (?ok=… o ?error=…) tras la acción del servidor. Flota sobre la pantalla:
 * en el celular arriba de la barra inferior y en la computadora en la esquina superior derecha.
 * El de éxito se cierra solo a los 6 segundos (no mientras el puntero o el foco están encima);
 * el de error se queda hasta que se cierra, para que dé tiempo de leerlo.
 * Al mostrarse se quitan ok y error de la dirección, para que recargar o compartir el enlace no lo repita.
 */
export function AvisoEmergente({ ok, error }: { ok?: string; error?: string }) {
  const sp = useSearchParams();
  // Una acción nueva con el mismo texto vuelve a poner ?ok= en la dirección: eso reabre el aviso.
  const senal = `${ok ?? ""}|${error ?? ""}|${sp.get("ok") ?? ""}|${sp.get("error") ?? ""}`;
  const [previa, setPrevia] = useState(senal);
  const [abierto, setAbierto] = useState(true);
  const [pausado, setPausado] = useState(false);
  if (senal !== previa) {
    setPrevia(senal);
    if (sp.get("ok") || sp.get("error")) setAbierto(true);
  }

  // Se limpia la dirección sin volver a pedir la página al servidor.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("ok") && !url.searchParams.has("error")) return;
    url.searchParams.delete("ok");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [senal]);

  const esError = !!error;
  useEffect(() => {
    if (!abierto || esError || pausado) return;
    const t = setTimeout(() => setAbierto(false), DURACION_MS);
    return () => clearTimeout(t);
  }, [abierto, esError, pausado, senal]);

  if (!abierto || (!ok && !error)) return null;
  return (
    <div
      role={esError ? "alert" : "status"}
      aria-live={esError ? "assertive" : "polite"}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
      className="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 flex items-start gap-3 overflow-hidden rounded-xl border border-mute bg-surface p-3 pl-5 shadow-[6px_6px_0_var(--navy)] md:inset-x-auto md:bottom-auto md:right-6 md:top-[calc(5rem+env(safe-area-inset-top))] md:w-96"
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${esError ? "bg-red" : "bg-verde-texto [[data-theme=dark]_&]:bg-green"}`} />
      <span aria-hidden="true" className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${esError ? "bg-red-soft text-red" : "bg-green-soft text-verde-texto [[data-theme=dark]_&]:text-green"}`}>
        {esError ? <TriangleAlert size={16} /> : <Check size={16} />}
      </span>
      <p className={`min-w-0 flex-1 self-center text-sm font-semibold [overflow-wrap:anywhere] ${esError ? "text-red" : ""}`}>{error || ok}</p>
      <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar aviso" className="-m-1 flex size-11 shrink-0 items-center justify-center rounded-md">
        <X size={18} />
      </button>
    </div>
  );
}
