"use client";

import { useState } from "react";

/** Elige una o más unidades: se escribe el número y se agrega; cada una queda como una etiqueta que se puede quitar. */
export function SelectorUnidades({ validas, name = "unidades", inicial = [] }: { validas: string[]; name?: string; inicial?: string[] }) {
  const [elegidas, setElegidas] = useState<string[]>(inicial);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState("");
  const idLista = `unidades-${name}`;

  function agregar() {
    const partes = texto.split(/[,;\s]+/).map((p) => p.trim()).filter(Boolean);
    if (!partes.length) return;
    const nuevas: string[] = [];
    const malas: string[] = [];
    for (const p of partes) {
      if (!validas.includes(p)) malas.push(p);
      else if (!elegidas.includes(p) && !nuevas.includes(p)) nuevas.push(p);
    }
    setElegidas((e) => [...e, ...nuevas]);
    setAviso(malas.length ? `No existe la unidad ${malas.join(", ")}.` : "");
    setTexto(malas.join(" "));
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
          list={idLista}
          inputMode="numeric"
          placeholder="Número de unidad"
          aria-label="Número de unidad"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3"
        />
        <datalist id={idLista}>
          {validas.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <button type="button" onClick={agregar} className="min-h-11 shrink-0 rounded-lg border border-navy bg-green px-4 font-extrabold text-[#132c4b]">
          Agregar
        </button>
      </div>
      {aviso && <p role="alert" className="text-xs font-semibold text-red">{aviso}</p>}
      <ul className="flex flex-wrap gap-2" aria-label="Unidades elegidas">
        {elegidas.map((u) => (
          <li key={u} className="flex items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-0 text-sm font-extrabold">
            Unidad {u}
            <button type="button" onClick={() => setElegidas((e) => e.filter((x) => x !== u))} aria-label={`Quitar la unidad ${u}`} className="flex size-11 items-center justify-center rounded-full text-lg leading-none hover:bg-track">
              ×
            </button>
            <input type="hidden" name={name} value={u} />
          </li>
        ))}
        {elegidas.length === 0 && <li className="text-xs text-mute">Aún no hay unidades. Agrega al menos una.</li>}
      </ul>
    </div>
  );
}
