"use client";

import { useActionState, useEffect, useRef } from "react";
import { preguntarAntes } from "@/app/admin/componentes";
import { buttonVariants } from "@/components/tge";
import { VOTO } from "@/lib/asambleas";

/** Lo que contesta una acción de la sala: nada si salió bien, o el motivo. Nunca cambia de pantalla, para no cortar la llamada. */
export type Resultado = { error?: string } | null;
const ERROR = (r: Resultado) => r?.error && <p role="alert" className="mt-2 rounded-lg bg-amber-soft p-2 text-sm font-semibold">{r.error}</p>;

/** Los tres botones para votar un punto. Se puede cambiar mientras la votación siga abierta. */
export function Boleta({ punto, voto, accion }: { punto: string; voto?: string; accion: (previo: Resultado, datos: FormData) => Promise<Resultado> }) {
  const [r, enviar, pendiente] = useActionState(accion, null);
  const caja = useRef<HTMLFormElement>(null);
  // Al abrirse la votación, la boleta se pone a la vista y el celular vibra donde se puede.
  useEffect(() => {
    caja.current?.closest("section")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    navigator.vibrate?.(200);
  }, []);
  return (
    <form ref={caja} action={enviar} aria-busy={pendiente}>
      <input type="hidden" name="punto" value={punto} />
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(VOTO).map(([k, v]) => (
          <button key={k} name="voto" value={k} disabled={pendiente} aria-pressed={voto === k} className={`min-h-14 rounded-lg border px-1 text-sm font-extrabold disabled:opacity-60 ${voto === k ? "border-tinta-fija bg-green text-tinta-fija outline-2 -outline-offset-2 outline-tinta-fija" : "border-mute bg-surface"}`}>
            {voto === k ? `✓ ${v}` : v}
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 text-sm font-semibold">
        {pendiente ? "Guardando tu voto…" : voto ? `Tu casa votó: ${VOTO[voto].toLowerCase()}. Puedes cambiarlo mientras siga abierta.` : "Tu casa todavía no vota."}
      </p>
      {ERROR(r)}
    </form>
  );
}

/** Un botón de la administración dentro de la sala (iniciar, abrir o cerrar votación). */
export function BotonSala({ children, accion, valor, mensaje, principal }: { children: string; accion: (previo: Resultado, datos: FormData) => Promise<Resultado>; valor: string; mensaje?: string; principal?: boolean }) {
  const [r, enviar, pendiente] = useActionState(accion, null);
  const confirmado = useRef(false);
  return (
    <form action={enviar}>
      <button name="valor" value={valor} disabled={pendiente} onClick={(e) => mensaje && preguntarAntes(e, confirmado, mensaje, children)} className={`${buttonVariants({ variant: principal ? "primary" : "secondary" })} w-full`}>
        {pendiente ? "Un momento…" : children}
      </button>
      {ERROR(r)}
    </form>
  );
}
