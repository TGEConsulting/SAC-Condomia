"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { campo } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { buttonVariants } from "@/components/tge";
import { CASA_RESTRINGIDA, MOTIVOS, type AvisoCasa } from "@/lib/interfon";
import { llamarCasa } from "./acciones";

const AVISO: Record<AvisoCasa, { texto: string; clase: string }> = {
  con_avisos: { texto: "Tiene los avisos encendidos.", clase: "bg-green-soft" },
  sin_avisos: { texto: "No tiene los avisos encendidos: solo se entera si tiene Condomia abierta. Si no contesta, sigue lo que diga la pantalla.", clase: "bg-amber-soft" },
  sin_cuenta: { texto: "No tiene cuenta en Condomia, así que no se le puede llamar. No dejes pasar, salvo que alguien de la casa reciba en la caseta.", clase: "bg-red-soft" },
};

/** Elegir la casa y decir quién llega. A las casas con restricción por adeudo no se les llama. Avisa antes de llamar si esa casa puede recibir el aviso, para no esperar en vano. */
export function FormularioLlamada({ casas, restringidas = [], inicial }: { casas: Record<string, AvisoCasa>; restringidas?: string[]; inicial?: { unidad: string; visitante: string; motivo: string } }) {
  const [unidad, setUnidad] = useState(inicial?.unidad ?? "");
  const ref = useRef<HTMLInputElement>(null);
  const aviso = restringidas.includes(unidad) ? { texto: CASA_RESTRINGIDA, clase: "bg-red-soft" } : casas[unidad] && AVISO[casas[unidad]];
  const hayLista = Object.keys(casas).length > 0;

  const revisar = useCallback((v: string) => {
    ref.current?.setCustomValidity(
      restringidas.includes(v) ? `A la casa ${v} no se le llama: está en «Unidades bloqueadas».` : !v || !hayLista ? "" : !casas[v] ? `La casa ${v} no existe en este condominio. Revisa el número.` : casas[v] === "sin_cuenta" ? `La casa ${v} no tiene cuenta en Condomia.` : "",
    );
  }, [casas, hayLista, restringidas]);
  // También la casa que ya venía puesta desde «Entregas esperadas».
  useEffect(() => revisar(unidad), [revisar, unidad]);

  return (
    <form action={llamarCasa} className="space-y-3 border-2 border-navy bg-surface p-4">
      <label className="block text-sm font-semibold">
        Número de casa
        <input ref={ref} name="unidad" required inputMode="numeric" maxLength={10} autoComplete="off" value={unidad} onChange={(e) => setUnidad(e.target.value.trim())} placeholder="Solo el número, ej. 53" className={`${campo} text-lg font-extrabold`} />
      </label>
      <p role="status" className={aviso ? `rounded-lg p-3 text-sm font-semibold ${aviso.clase}` : "sr-only"}>
        {aviso && `Casa ${unidad}: ${aviso.texto}`}
      </p>
      <label className="block text-sm font-semibold">
        Quién llega
        <input name="visitante" required minLength={2} maxLength={80} autoComplete="off" autoCapitalize="words" defaultValue={inicial?.visitante} placeholder="Nombre de la persona o empresa" className={campo} />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Motivo</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {Object.entries(MOTIVOS).map(([v, t], i) => (
            <label key={v} className="flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg border border-mute bg-surface p-2 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
              <input type="radio" name="motivo" value={v} defaultChecked={inicial?.motivo ? v === inicial.motivo : i === 0} required className="size-4 shrink-0 accent-green" />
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
