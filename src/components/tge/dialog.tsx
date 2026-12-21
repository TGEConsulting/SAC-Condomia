"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "./cn";

/*
 * Ventana (Dialog) y panel lateral (Sheet) de TGE UI. TGE UI usa @radix-ui/react-dialog; aquí se usa el
 * elemento <dialog> del navegador con showModal(), que da lo mismo sin librería: retiene el foco, deja inerte
 * el resto de la página, se cierra con Esc y devuelve el foco al botón que la abrió.
 * Uso igual que en TGE UI:
 *   <Dialog><DialogTrigger asChild><Button>Borrar</Button></DialogTrigger>
 *     <DialogContent title="¿Borrar el gasto?" footer={<DialogClose asChild><Button variant="secondary">Cancelar</Button></DialogClose>}>…</DialogContent>
 *   </Dialog>
 */

type Contexto = { abierto: boolean; cambiar: (abierto: boolean) => void };
const ContextoDialog = React.createContext<Contexto | null>(null);

function useDialogo() {
  const c = React.useContext(ContextoDialog);
  if (!c) throw new Error("DialogTrigger, DialogClose y DialogContent van dentro de <Dialog>.");
  return c;
}

export function Dialog({
  open,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (abierto: boolean) => void;
  children: React.ReactNode;
}) {
  const [interno, setInterno] = React.useState(defaultOpen);
  const abierto = open ?? interno;
  const cambiar = React.useCallback(
    (a: boolean) => {
      if (open === undefined) setInterno(a);
      onOpenChange?.(a);
    },
    [open, onOpenChange],
  );
  return <ContextoDialog.Provider value={{ abierto, cambiar }}>{children}</ContextoDialog.Provider>;
}

type PropsDisparador = React.ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean };

/** Con asChild, el hijo (un Button, por ejemplo) recibe el clic en lugar de envolverlo en otro botón. */
function Disparador({ asChild, children, onClick, accion, ...props }: PropsDisparador & { accion: () => void }) {
  const alClic = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e);
    if (!e.defaultPrevented) accion();
  };
  if (asChild && React.isValidElement<{ onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void }>(children)) {
    const propio = children.props.onClick;
    return React.cloneElement(children, {
      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
        propio?.(e);
        alClic(e);
      },
    });
  }
  return (
    <button type="button" onClick={alClic} {...props}>
      {children}
    </button>
  );
}

export function DialogTrigger(props: PropsDisparador) {
  const { cambiar } = useDialogo();
  return <Disparador {...props} accion={() => cambiar(true)} />;
}

export function DialogClose(props: PropsDisparador) {
  const { cambiar } = useDialogo();
  return <Disparador {...props} accion={() => cambiar(false)} />;
}

interface ContentProps extends Omit<React.DialogHTMLAttributes<HTMLDialogElement>, "title" | "open"> {
  title: string;
  description?: string;
  /** Pie con acciones (por ejemplo Cancelar y Guardar). */
  footer?: React.ReactNode;
}

/** Abre y cierra el <dialog> según el estado de <Dialog>, y avisa cuando el usuario lo cierra con Esc o tocando fuera. */
function useModal(abierto: boolean, cambiar: (a: boolean) => void) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  const alCerrar = () => cambiar(false);
  // Tocar el fondo oscuro (fuera de la caja) cierra la ventana, como en TGE UI.
  const alClicFondo = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) cambiar(false);
  };
  return { ref, alCerrar, alClicFondo };
}

const fondo = "backdrop:bg-black/50 text-card-foreground";
const botonCerrar =
  "absolute inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-ring";

/** Ventana para confirmar o capturar algo corto. */
export function DialogContent({ title, description, footer, className, children, ...props }: ContentProps) {
  const { abierto, cambiar } = useDialogo();
  const { ref, alCerrar, alClicFondo } = useModal(abierto, cambiar);
  const idTitulo = React.useId();
  const idDescripcion = React.useId();
  return (
    <dialog
      ref={ref}
      onClose={alCerrar}
      onClick={alClicFondo}
      aria-labelledby={idTitulo}
      aria-describedby={description ? idDescripcion : undefined}
      className={cn(
        fondo,
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-border bg-card p-0 shadow-lg",
        className,
      )}
      {...props}
    >
      {abierto && (
        <div className="relative p-6">
          <h2 id={idTitulo} className="pr-10 text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p id={idDescripcion} className="mt-1 text-sm text-muted-foreground">
              {description}
            </p>
          )}
          <div className="mt-4">{children}</div>
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
          <button type="button" aria-label="Cerrar" onClick={() => cambiar(false)} className={cn(botonCerrar, "right-2 top-2")}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </dialog>
  );
}

/** Panel lateral para formularios largos, en lugar de una ventana grande. */
export const Sheet = Dialog;
export const SheetTrigger = DialogTrigger;

export function SheetContent({ title, description, footer, side = "right", className, children, ...props }: ContentProps & { side?: "right" | "left" }) {
  const { abierto, cambiar } = useDialogo();
  const { ref, alCerrar, alClicFondo } = useModal(abierto, cambiar);
  const idTitulo = React.useId();
  const idDescripcion = React.useId();
  return (
    <dialog
      ref={ref}
      onClose={alCerrar}
      onClick={alClicFondo}
      aria-labelledby={idTitulo}
      aria-describedby={description ? idDescripcion : undefined}
      className={cn(
        fondo,
        "fixed top-0 m-0 h-dvh max-h-none w-full max-w-md border-border bg-card p-0 shadow-lg",
        side === "right" ? "left-auto right-0 border-l" : "left-0 right-auto border-r",
        className,
      )}
      {...props}
    >
      {abierto && (
        <div className="relative flex h-full flex-col">
          <div className="border-b border-border p-5 pr-14">
            <h2 id={idTitulo} className="text-lg font-semibold">
              {title}
            </h2>
            {description && (
              <p id={idDescripcion} className="mt-1 text-sm text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border p-5">{footer}</div>}
          <button type="button" aria-label="Cerrar" onClick={() => cambiar(false)} className={cn(botonCerrar, "right-2 top-3")}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </dialog>
  );
}
