"use client";

import { useEffect, useState } from "react";
import { firmarAviso } from "./aviso-firma-acciones";
import { FirmaCanvas } from "./aviso/firma-canvas";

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
  children: React.ReactNode;
};

/** Ventana que aparece al iniciar sesión mientras el propietario no haya firmado el aviso de privacidad vigente. */
export function PopupAviso({ clave, avisoId, titulo, nombre, unidad, correo, telefono, cuotasVencidas, fondoVencido, encuestas, children }: Props) {
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
      if (!sessionStorage.getItem(clave)) setAbierto(true);
    } catch {
      setAbierto(true);
    }
  }, [clave]);

  if (!abierto) return null;
  const cerrar = () => {
    try {
      sessionStorage.setItem(clave, "1");
    } catch {}
    setAbierto(false);
  };
  const debe = cuotasVencidas > 0.009 || fondoVencido > 0.009;

  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-[420px] overflow-y-auto rounded-t-2xl border-2 border-navy bg-bg p-4 sm:rounded-2xl">
        {avisoId && (
          <>
            <h2 className="text-lg font-extrabold">Firma el aviso de privacidad</h2>
            <p className="mt-1 text-sm text-mute">Con tu firma recibirás cada mes por correo el estado de cuenta del banco y podrás consultar los anteriores.</p>
          </>
        )}

        {debe && (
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
          </div>
        )}

        {encuestas.length > 0 && (
          <div role="status" className="mt-3 rounded-xl border-2 border-navy bg-green-soft p-3 text-sm">
            <p className="font-extrabold">{encuestas.length > 1 ? "Tienes encuestas por contestar" : "Tienes una encuesta por contestar"}</p>
            <ul className="mt-2 space-y-2">
              {encuestas.map((e) => (
                <li key={e.href} className="flex items-center justify-between gap-2">
                  <span>{e.titulo}</span>
                  <a href={e.href} className="inline-flex min-h-11 shrink-0 items-center border-2 border-navy bg-green px-3 font-extrabold text-[#132c4b]">
                    Contestar
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs">Este aviso aparecerá cada vez que inicies sesión hasta que la contestes.</p>
          </div>
        )}

        {!avisoId && (
          <button type="button" onClick={cerrar} className="mt-3 min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]">
            Entendido
          </button>
        )}

        {avisoId && (
        <>
        <details className="mt-3 rounded-xl border border-line bg-surface p-3">
          <summary className="cursor-pointer text-sm font-semibold">Leer el aviso completo</summary>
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
            <input name="telefono" type="tel" inputMode="tel" maxLength={25} defaultValue={telefono} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          </label>
          <div>
            <p className="mb-1 font-semibold">Tu firma</p>
            <FirmaCanvas />
          </div>
          <label className="flex items-start gap-3 font-semibold">
            <input type="checkbox" name="acepto" className="mt-0.5 size-5 shrink-0 accent-[#8cc56f]" />
            Declaro que leí y entendí este aviso, otorgo mi consentimiento y autorizo la entrega de mi estado de cuenta mensual exclusivamente a mi persona.
          </label>
          <button className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]">Firmar aviso</button>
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
