"use client";

import { useState } from "react";

/** Contenido común de un renglón corto: qué es, un dato de apoyo, el valor que importa y su estado. */
export type Corto = {
  titulo: React.ReactNode;
  detalle?: React.ReactNode;
  valor?: React.ReactNode;
  estado?: React.ReactNode;
};

const LINEA = "flex min-h-14 w-full cursor-pointer touch-manipulation items-center justify-between gap-3 px-3 py-2 text-left focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue active:bg-track";

function Contenido({ titulo, detalle, valor, estado }: Corto) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 group-open/r:line-clamp-none group-aria-expanded/r:line-clamp-none text-sm font-extrabold leading-snug sm:text-base [overflow-wrap:anywhere]">{titulo}</span>
        {detalle && <span className="line-clamp-2 group-open/r:line-clamp-none group-aria-expanded/r:line-clamp-none text-[0.8125rem] leading-snug text-mute sm:text-sm [overflow-wrap:anywhere]">{detalle}</span>}
      </span>
      {(valor || estado) && (
        <span className="flex max-w-[46%] shrink-0 flex-col items-end gap-0.5 text-right">
          {valor && <span className="text-sm font-extrabold tabular-nums sm:text-base">{valor}</span>}
          {estado}
        </span>
      )}
    </>
  );
}

/**
 * Primera celda de un renglón de tabla. En computadora no se ve; en celular es lo único que se ve hasta que se toca,
 * y entonces aparecen debajo las demás celdas con el nombre de su columna (ver «Renglones cortos» en globals.css).
 */
export function FilaCorta({ abierta: alInicio = false, ...corto }: Corto & { abierta?: boolean }) {
  const [abierta, setAbierta] = useState(alInicio);
  return (
    <td className="fila-corta">
      <button type="button" aria-expanded={abierta} onClick={() => setAbierta((a) => !a)} className={`group/r con-flecha ${LINEA}`}>
        <Contenido {...corto} />
      </button>
    </td>
  );
}

/** Lista de renglones plegables, en una sola caja. */
export function Renglones({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <ul id={id} className={`overflow-hidden rounded-xl border border-line bg-surface ${className}`}>
      {children}
    </ul>
  );
}

/** Renglón corto que se despliega al tocarlo. Va dentro de <Renglones>. Con el mismo `grupo`, abrir uno cierra los demás. */
export function Renglon({ children, abierto = false, className = "", id, grupo, ...corto }: Corto & { children: React.ReactNode; abierto?: boolean; className?: string; id?: string; grupo?: string }) {
  return (
    <li id={id} data-fila className={`scroll-mt-24 border-b border-line last:border-b-0 ${className}`}>
      <details open={abierto} name={grupo} className="group/r">
        <summary className={`con-flecha ${LINEA}`}>
          <Contenido {...corto} />
        </summary>
        <div className="border-t border-dashed border-line px-3 py-3 text-sm">{children}</div>
      </details>
    </li>
  );
}
