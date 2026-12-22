"use client";

import { useRef, useState } from "react";
import { campo } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { buttonVariants } from "@/components/tge";
import { MOTIVOS, type AvisoCasa } from "@/lib/interfon";
import { llamarCasa } from "./acciones";

const AVISO: Record<AvisoCasa, { texto: string; clase: string }> = {
  con_avisos: { texto: "Tiene los avisos encendidos.", clase: "bg-green-soft" },
  sin_avisos: { texto: "No tiene los avisos encendidos: solo se entera si tiene Condomia abierta. Si no contesta, búscala como siempre.", clase: "bg-amber-soft" },
  sin_cuenta: { texto: "No tiene cuenta en Condomia, así que no se le puede llamar por aquí. Búscala como siempre.", clase: "bg-red-soft" },
};

/** Elegir la casa y decir quién llega. Avisa antes de llamar si esa casa puede recibir el aviso, para no esperar en vano. */
export function FormularioLlamada({ casas }: { casas: Record<string, AvisoCasa> }) {
  const [unidad, setUnidad] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const aviso = casas[unidad];
  const hayLista = Object.keys(casas).length > 0;

  function revisar(v: string) {
    setUnidad(v);
    ref.current?.setCustomValidity(
      !v || !hayLista ? "" : !casas[v] ? `La casa ${v} no existe en este condominio. Revisa el número.` : casas[v] === "sin_cuenta" ? `La casa ${v} no tiene cuenta en Condomia.` : "",
    );
  }

  return (
    <form action={llamarCasa} className="space-y-3 border-2 border-navy bg-surface p-4">
      <label className="block text-sm font-semibold">
        Número de casa
        <input ref={ref} name="unidad" required inputMode="numeric" maxLength={10} autoComplete="off" value={unidad} onChange={(e) => revisar(e.target.value.trim())} placeholder="Solo el número, ej. 53" className={`${campo} text-lg font-extrabold`} />
      </label>
      <p role="status" className={aviso ? `rounded-lg p-3 text-sm font-semibold ${AVISO[aviso].clase}` : "sr-only"}>
        {aviso && `Casa ${unidad}: ${AVISO[aviso].texto}`}
      </p>
      <label className="block text-sm font-semibold">
        Quién llega
        <input name="visitante" required minLength={2} maxLength={80} autoComplete="off" autoCapitalize="words" placeholder="Nombre de la persona o empresa" className={campo} />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Motivo</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {Object.entries(MOTIVOS).map(([v, t], i) => (
            <label key={v} className="flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg border border-mute bg-surface p-2 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
              <input type="radio" name="motivo" value={v} defaultChecked={i === 0} required className="size-4 shrink-0 accent-green" />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <BotonEnvio className={`${buttonVariants({ size: "lg" })} w-full`} pendiente="Llamando…">
        Llamar a la casa
      </BotonEnvio>
      <p className="text-xs text-mute">El residente recibe el nombre y el motivo. Condomia no te muestra su teléfono.</p>
    </form>
  );
}
