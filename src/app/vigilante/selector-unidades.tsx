"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Elige una o más unidades: se escribe el número y se agrega; cada una queda como una etiqueta que se puede quitar.
 * Lo escrito se agrega solo al salir del campo, y el envío se detiene en el teléfono (sin ir al servidor) si quedó
 * un número que no existe, una unidad bloqueada o, con `requerida`, ninguna unidad: así no se pierden las fotos ya tomadas.
 * Con `esperadas` (unidad → descripción), avisa al vigilante si una unidad elegida tiene una entrega que el residente autorizó.
 */
export function SelectorUnidades({ validas, name = "unidades", inicial = [], bloqueadas = [], requerida = false, esperadas }: { validas: string[]; name?: string; inicial?: string[]; bloqueadas?: string[]; requerida?: boolean; esperadas?: Record<string, string[]> }) {
  const [elegidas, setElegidas] = useState<string[]>(inicial);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState("");
  const idLista = useId();
  const campo = useRef<HTMLInputElement>(null);

  const falta = aviso || (requerida && elegidas.length === 0 ? "Agrega al menos una unidad." : "");
  useEffect(() => {
    campo.current?.setCustomValidity(falta);
  }, [falta]);

  function agregar() {
    const partes = texto.split(/[,;\s]+/).map((p) => p.trim()).filter(Boolean);
    if (!partes.length) {
      setAviso("");
      return;
    }
    const nuevas: string[] = [];
    const malas: string[] = [];
    const conAdeudo: string[] = [];
    for (const p of partes) {
      // Sin lista (no se pudo consultar) no se bloquea: el servidor lo comprueba de todos modos.
      if (validas.length > 0 && !validas.includes(p)) malas.push(p);
      else if (bloqueadas.includes(p)) conAdeudo.push(p);
      else if (!elegidas.includes(p) && !nuevas.includes(p)) nuevas.push(p);
    }
    setElegidas((e) => [...e, ...nuevas.filter((n) => !e.includes(n))]);
    setAviso(
      [
        malas.length ? `No existe la unidad ${malas.join(", ")}.` : "",
        conAdeudo.length ? `La unidad ${conAdeudo.join(", ")} está bloqueada por adeudo: no puede recibir paquetería.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    setTexto([...malas, ...conAdeudo].join(" "));
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          ref={campo}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={agregar}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
          list={idLista}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Número de unidad"
          aria-label="Número de unidad"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3"
        />
        <datalist id={idLista}>
          {validas.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <button type="button" onClick={agregar} className="min-h-11 shrink-0 touch-manipulation rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija">
          Agregar
        </button>
      </div>
      {aviso && <p role="alert" className="text-sm font-semibold text-red">{aviso} Corrige o borra el número.</p>}
      {esperadas && elegidas.some((u) => esperadas[u]?.length) && (
        <div role="status" className="space-y-1 rounded-lg border-2 border-navy bg-amber-soft p-3 text-sm">
          {elegidas
            .filter((u) => esperadas[u]?.length)
            .map((u) => (
              <p key={u}>
                <strong>La unidad {u} tiene {esperadas[u].length === 1 ? "una entrega esperada" : `${esperadas[u].length} entregas esperadas`}</strong>, autorizada por el residente: {esperadas[u].join("; ")}.
              </p>
            ))}
          <p>Si es la misma, regístrala desde Entregas esperadas para respetar lo que pidió el residente.</p>
          <Link href="/vigilante/paquetes-esperados" className="inline-flex min-h-11 items-center font-extrabold underline">Ir a Entregas esperadas</Link>
        </div>
      )}
      <ul className="flex flex-wrap gap-2" aria-label="Unidades elegidas">
        {elegidas.map((u) => (
          <li key={u} className="flex items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-0 text-sm font-extrabold">
            Unidad {u}
            <button type="button" onClick={() => setElegidas((e) => e.filter((x) => x !== u))} aria-label={`Quitar la unidad ${u}`} className="flex size-11 touch-manipulation items-center justify-center rounded-full text-lg leading-none active:bg-track">
              ×
            </button>
            <input type="hidden" name={name} value={u} />
          </li>
        ))}
        {elegidas.length === 0 && <li className="text-xs text-mute">{requerida ? "Aún no hay unidades. Agrega al menos una." : "Sin unidades adicionales."}</li>}
      </ul>
    </div>
  );
}
