"use client";

import { useState } from "react";
import { Sheet, SheetContent } from "@/components/tge";

/**
 * Botón que abre un panel lateral con el formulario para editar un registro. La lista queda solo de lectura, así nadie
 * cambia un dato sin querer. `sello` cambia cada vez que el servidor vuelve a pintar la página: si ya se envió algo, el panel se cierra.
 */
export function PanelEdicion({ boton = "Editar", etiqueta, titulo, descripcion, sello, className = "", children }: { boton?: string; etiqueta?: string; titulo: string; descripcion?: string; sello: number; className?: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [visto, setVisto] = useState(sello);
  if (sello !== visto) {
    setVisto(sello);
    if (enviado) {
      setEnviado(false);
      setAbierto(false);
    }
  }
  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <button type="button" aria-haspopup="dialog" aria-label={etiqueta} onClick={() => setAbierto(true)} className={className}>
        {boton}
      </button>
      <SheetContent title={titulo} description={descripcion}>
        <div onSubmit={() => setEnviado(true)}>{children}</div>
      </SheetContent>
    </Sheet>
  );
}
