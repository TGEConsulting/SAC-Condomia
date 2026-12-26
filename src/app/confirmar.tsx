"use client";

import { useSyncExternalStore } from "react";
import { Button, Dialog, DialogContent } from "@/components/tge";

type Pregunta = { titulo: string; detalle: string; accion: string; peligro: boolean; responder: (si: boolean) => void };

let actual: Pregunta | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};

const DELICADO = /elimin|cancel|revoc|rechaz|quitar|borrar|anular|suspend|desactiv|retener/i;

/**
 * Pregunta antes de hacer algo que no se deshace, con la ventana de TGE UI en lugar de la del navegador.
 * La primera pregunta del mensaje es el título y lo demás la explicación. Se resuelve en false si se cierra sin elegir.
 */
export function confirmar(mensaje: string, { accion = "Confirmar", peligro }: { accion?: string; peligro?: boolean } = {}): Promise<boolean> {
  actual?.responder(false);
  const fin = mensaje.indexOf("? ");
  return new Promise((resolver) => {
    actual = {
      titulo: fin > 0 ? mensaje.slice(0, fin + 1) : mensaje,
      detalle: fin > 0 ? mensaje.slice(fin + 2) : "",
      accion,
      peligro: peligro ?? DELICADO.test(accion),
      responder: (si) => {
        actual = null;
        avisar();
        resolver(si);
      },
    };
    avisar();
  });
}

/** Ventana de confirmación; va una sola vez en la raíz, como los avisos. */
export function VentanaConfirmar() {
  const p = useSyncExternalStore(suscribir, () => actual, () => null);
  return (
    <Dialog open={!!p} onOpenChange={(abierto) => !abierto && p?.responder(false)}>
      <DialogContent
        role="alertdialog"
        title={p?.titulo ?? ""}
        description={p?.detalle}
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => p?.responder(false)}>
              Volver
            </Button>
            <Button variant={p?.peligro ? "danger" : "primary"} onClick={() => p?.responder(true)}>
              {p?.accion}
            </Button>
          </>
        }
      />
    </Dialog>
  );
}
