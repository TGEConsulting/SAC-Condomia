"use client";

import { useEffect, useRef, useState } from "react";
import { Enlace as Link } from "@/app/enlace";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { BotonEnvio } from "@/app/admin/componentes";
import { firmarAviso } from "./aviso-firma-acciones";
import { FirmaCanvas } from "./aviso/firma-canvas";
import { ImagenAmpliable } from "@/components/ImagenAmpliable";
import { useAtraparFoco } from "@/lib/atrapar-foco";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

type Props = {
  clave: string;
  avisoId: string | null;
  titulo: string;
  nombre: string;
  unidad: string;
  correo: string;
  telefono: string;
  cuotasVencidas: number;
  fondoVencido: number;
  encuestas: { titulo: string; href: string }[];
  comunicados: { titulo: string; cuerpo: string; imagen: string | null }[];
  children: React.ReactNode;
};

/** Ventana que aparece al iniciar sesión mientras el propietario no haya firmado el aviso de privacidad vigente. */
export function PopupAviso({ clave, avisoId, titulo, nombre, unidad, correo, telefono, cuotasVencidas, fondoVencido, encuestas, comunicados, children }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [ocultos, setOcultos] = useState<string[]>([]);
  const caja = useRef<HTMLDivElement>(null);
  // En la pantalla del aviso está el mismo formulario y ahí se ven sus mensajes (también el error al firmar): la ventana no la tapa.
  const enAviso = usePathname().startsWith("/residente/aviso");

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
      if (!sessionStorage.getItem(clave)) setAbierto(true);
    } catch {
      setAbierto(true);
    }
    try {
      setOcultos((JSON.parse(localStorage.getItem(`${clave}-vistos`) ?? "[]") as string[]).filter((x) => !x.startsWith("enc:")));
    } catch {}
  }, [clave]);

  const debe = cuotasVencidas > 0.009 || fondoVencido > 0.009;
  const claveAdeudo = `adeudo:${cuotasVencidas}:${fondoVencido}`;
  const claves = [...(debe ? [claveAdeudo] : []), ...encuestas.map((e) => "enc:" + e.href), ...comunicados.map((x) => "com:" + x.titulo)];
  const visibles = claves.filter((k) => !ocultos.includes(k));
  const mostrado = abierto && !enAviso && (!!avisoId || visibles.length > 0);

  useAtraparFoco(caja, mostrado);

  // Al abrirse, el foco entra a la ventana, el fondo deja de desplazarse y Escape la cierra (igual que «Cerrar»).
  useEffect(() => {
    if (!mostrado) return;
    caja.current?.focus();
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      try {
        sessionStorage.setItem(clave, "1");
      } catch {}
      setAbierto(false);
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = previo;
    };
  }, [mostrado, clave]);

  if (!mostrado) return null;
  const cerrar = () => {
    try {
      sessionStorage.setItem(clave, "1");
    } catch {}
    setAbierto(false);
  };
  const entendido = (k: string) => {
    const nuevos = [...ocultos, k];
    setOcultos(nuevos);
    try {
      localStorage.setItem(`${clave}-vistos`, JSON.stringify(nuevos.filter((x) => !x.startsWith("enc:")).slice(-100)));
    } catch {}
  };
  const boton = (k: string) => (
    <button type="button" onClick={() => entendido(k)} className="mt-3 min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija">
      Entendido
    </button>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div ref={caja} tabIndex={-1} className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto outline-none rounded-t-2xl border-2 border-navy bg-bg p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-2xl sm:pb-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 pt-2 text-lg font-extrabold">{avisoId ? "Firma el aviso de privacidad" : "Avisos de la administración"}</h2>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="-mr-2 -mt-1 grid size-11 shrink-0 touch-manipulation place-items-center rounded-full active:bg-track">
            <X size={22} aria-hidden />
          </button>
        </div>
        {avisoId && <p className="mt-1 text-sm text-mute">Con tu firma recibirás cada mes por correo el estado de cuenta del banco y podrás consultar los anteriores.</p>}

        {debe && !ocultos.includes(claveAdeudo) && (
          <div role="status" className="mt-3 rounded-xl border-2 border-red bg-red-soft p-3 text-sm">
            <p className="font-extrabold text-red">Adeudo vencido de tu unidad {unidad}</p>
            <ul className="mt-1 space-y-0.5">
              {cuotasVencidas > 0.009 && (
                <li>
                  Cuotas vencidas: <strong>{MXN.format(cuotasVencidas)}</strong>
                </li>
              )}
              {fondoVencido > 0.009 && (
                <li>
                  Fondo de reserva vencido: <strong>{MXN.format(fondoVencido)}</strong>
                </li>
              )}
            </ul>
            <p className="mt-2 text-xs">Cualquier duda o aclaración, favor de reportarla a Administración.</p>
            {boton(claveAdeudo)}
          </div>
        )}

        {encuestas
          .filter((e) => !ocultos.includes("enc:" + e.href))
          .map((e) => (
            <div key={e.href} role="status" className="mt-3 rounded-xl border-2 border-navy bg-green-soft p-3 text-sm">
              <p className="font-extrabold">Tienes una encuesta por contestar</p>
              <p className="mt-1">{e.titulo}</p>
              {/* Al ir a contestar, la ventana se cierra y no vuelve a salir encima de la encuesta. */}
              <Link href={e.href} onClick={cerrar} className="mt-2 inline-flex min-h-11 w-full items-center justify-center border-2 border-navy bg-green px-3 font-extrabold text-tinta-fija">
                Contestar
              </Link>
              <p className="mt-2 text-xs">Este aviso aparecerá cada vez que inicies sesión hasta que la contestes.</p>
              {boton("enc:" + e.href)}
            </div>
          ))}

        {comunicados
          .filter((x) => !ocultos.includes("com:" + x.titulo))
          .map((x) => (
            <div key={x.titulo} role="status" className="mt-3 rounded-xl border-2 border-navy bg-surface p-3 text-sm">
              <p className="font-extrabold">{x.titulo}</p>
              {x.cuerpo && <p className="mt-1 max-h-60 overflow-y-auto whitespace-pre-line">{x.cuerpo}</p>}
              {x.imagen && <ImagenAmpliable url={x.imagen} alt={x.titulo} className="mt-2" />}
              {boton("com:" + x.titulo)}
            </div>
          ))}

        {avisoId && (
        <>
        <details className="mt-3 rounded-xl border border-line bg-surface p-3">
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold"><span>Leer el aviso completo</span></summary>
          <div className="mt-3 max-h-64 overflow-y-auto pr-1">{children}</div>
        </details>

        <form action={firmarAviso} className="mt-3 space-y-3 text-sm">
          <input type="hidden" name="aviso" value={avisoId} />
          <div className="grid grid-cols-2 gap-3">
            <p>
              <span className="block text-xs font-semibold text-mute">Nombre</span>
              {nombre}
            </p>
            <p>
              <span className="block text-xs font-semibold text-mute">Unidad</span>
              {unidad}
            </p>
            <p className="col-span-2 break-all">
              <span className="block text-xs font-semibold text-mute">Correo registrado</span>
              {correo}
            </p>
          </div>
          <label className="block font-semibold">
            Teléfono de contacto
            <input name="telefono" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} defaultValue={telefono} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          </label>
          <div>
            <p className="mb-1 font-semibold">Tu firma</p>
            <FirmaCanvas />
          </div>
          <label className="flex items-start gap-3 font-semibold">
            <input type="checkbox" name="acepto" required className="mt-0.5 size-5 shrink-0 accent-green" />
            Declaro que leí y entendí este aviso, otorgo mi consentimiento y autorizo la entrega de mi estado de cuenta mensual exclusivamente a mi persona.
          </label>
          <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Firmando…">Firmar aviso</BotonEnvio>
        </form>
        <button type="button" onClick={cerrar} className="mt-2 min-h-11 w-full text-sm font-semibold underline">
          Firmar más tarde
        </button>
        </>
        )}
      </div>
    </div>
  );
}
