"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "./cn";

export interface Comando {
  id: string;
  etiqueta: string;
  grupo?: string;
  /** Otras palabras con las que también se encuentra («pagar», «morosos»); no se muestran. */
  claves?: string;
  accion: () => void;
}

/**
 * Paleta de comandos de TGE UI: Ctrl + K (o Cmd + K) para buscar y ejecutar acciones.
 * Igual que en TGE UI, pero con el <dialog> del navegador en lugar de @radix-ui/react-dialog.
 * `boton` muestra además un botón «Buscar» para abrirla sin teclado (en el celular no hay Ctrl + K).
 */
export function CommandPalette({ comandos, boton, className, ejemplo = "Buscar una sección" }: { comandos: Comando[]; boton?: boolean; className?: string; ejemplo?: string }) {
  const [abierta, setAbierta] = React.useState(false);
  const [texto, setTexto] = React.useState("");
  const [activo, setActivo] = React.useState(0);
  const listaId = React.useId();
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAbierta((a) => !a);
      }
    };
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, []);

  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);

  const cerrar = () => {
    setAbierta(false);
    setTexto("");
    setActivo(0);
  };

  const normal = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const visibles = comandos.filter((c) => normal(texto).split(/\s+/).every((t) => normal(`${c.etiqueta} ${c.grupo ?? ""} ${c.claves ?? ""}`).includes(t)));

  const ejecutar = (c: Comando) => {
    cerrar();
    c.accion();
  };

  return (
    <>
      {boton && (
        <button
          type="button"
          onClick={() => setAbierta(true)}
          aria-label="Buscar"
          aria-keyshortcuts="Control+K"
          className={cn("inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:bg-primary-soft", className)}
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Buscar</span>
          <kbd className="hidden rounded border border-border px-1.5 text-xs lg:inline">Ctrl K</kbd>
        </button>
      )}
      <dialog
        ref={ref}
        aria-label="Buscar acciones"
        onClose={cerrar}
        onClick={(e) => e.target === e.currentTarget && cerrar()}
        className="mx-auto mt-[15vh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground shadow-lg backdrop:bg-black/50"
      >
        {abierta && (
          <>
            <div className="flex items-center gap-2 border-b border-border px-4">
              <Search className="size-4 text-muted-foreground" aria-hidden="true" />
              <input
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls={listaId}
                aria-activedescendant={visibles[activo] ? `${listaId}-${visibles[activo].id}` : undefined}
                aria-label="Buscar acciones"
                placeholder={ejemplo}
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setActivo(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActivo((i) => Math.min(i + 1, visibles.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActivo((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter" && visibles[activo]) {
                    e.preventDefault();
                    ejecutar(visibles[activo]);
                  }
                }}
                className="h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
            <ul id={listaId} role="listbox" aria-label="Acciones" className="max-h-80 overflow-y-auto p-2">
              {visibles.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sin resultados</li>}
              {visibles.map((c, i) => (
                <li
                  key={c.id}
                  id={`${listaId}-${c.id}`}
                  role="option"
                  aria-selected={i === activo}
                  onMouseEnter={() => setActivo(i)}
                  onClick={() => ejecutar(c)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-between rounded-md px-3 text-sm",
                    i === activo ? "bg-primary-soft text-foreground" : "text-foreground",
                  )}
                >
                  {c.etiqueta}
                  {c.grupo && <span className="text-xs text-muted-foreground">{c.grupo}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </>
  );
}
