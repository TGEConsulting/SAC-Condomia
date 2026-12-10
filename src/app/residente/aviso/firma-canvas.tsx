"use client";

import { useEffect, useRef, useState } from "react";

/** Lienzo para firmar con el dedo o el mouse; deja la firma como imagen PNG en un campo oculto. */
export function FirmaCanvas({ name = "firma" }: { name?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const dibujando = useRef(false);
  const guardia = useRef<HTMLInputElement>(null);
  const [vacia, setVacia] = useState(true);
  const [falta, setFalta] = useState(false);

  // Sin firma el formulario no se envía: el aviso sale junto al recuadro en vez de perderse lo capturado.
  useEffect(() => {
    guardia.current?.setCustomValidity(vacia ? "Dibuja tu firma en el recuadro." : "");
  }, [vacia]);

  const limpiar = () => {
    const c = lienzo.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#132c4b";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (campo.current) campo.current.value = "";
    setVacia(true);
  };

  useEffect(limpiar, []);

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = lienzo.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };

  return (
    <div>
      <canvas
        ref={lienzo}
        width={560}
        height={240}
        aria-label="Espacio para tu firma"
        className="block w-full touch-none border-2 border-navy bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dibujando.current = true;
          const ctx = lienzo.current!.getContext("2d")!;
          const p = punto(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.01, p.y + 0.01);
          ctx.stroke();
        }}
        onPointerMove={(e) => {
          if (!dibujando.current) return;
          const ctx = lienzo.current!.getContext("2d")!;
          const p = punto(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          if (!dibujando.current) return;
          dibujando.current = false;
          if (campo.current) campo.current.value = lienzo.current!.toDataURL("image/png");
          setVacia(false);
          setFalta(false);
        }}
        onPointerCancel={() => {
          dibujando.current = false;
        }}
      />
      <input ref={campo} type="hidden" name={name} />
      <input ref={guardia} aria-hidden tabIndex={-1} className="sr-only" defaultValue="" onInvalid={() => setFalta(true)} />
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-mute">
        {falta && vacia ? (
          <span role="alert" className="text-sm font-semibold text-red">Falta tu firma: dibújala en el recuadro.</span>
        ) : (
          <span>{vacia ? "Firma dentro del recuadro." : "Firma lista."}</span>
        )}
        <button type="button" onClick={limpiar} className="min-h-11 shrink-0 px-3 font-semibold underline">
          Borrar y repetir
        </button>
      </div>
    </div>
  );
}
