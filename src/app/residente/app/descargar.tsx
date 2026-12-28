"use client";

import { useEffect, useState } from "react";
import type { Descarga } from "@/lib/app-android";
import { appCelular } from "../app-celular";
import { useEquipo } from "./equipo";

export const BOTON = "inline-flex min-h-11 touch-manipulation items-center justify-center border-2 border-navy text-center font-extrabold";

/** Los nombres en negritas son los que mostró Android en español de México (movil/pruebas-descarga.py); cambian un poco entre marcas. */
export function PasosParaInstalar() {
  return (
    <>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          Si dice que el archivo puede ser dañino, elige <strong>Descargar de todos modos</strong>. Suele decirlo de las apps que no vienen de Google Play.
        </li>
        <li>
          Al terminar, toca <strong>Abrir</strong>. Si ya no lo ves, busca <strong>Condomia</strong> en las notificaciones o en las descargas del celular.
        </li>
        <li>
          La primera vez Android pide un permiso. Toca <strong>Configuración</strong> y enciende el interruptor: dice <strong>Confiar en esta fuente</strong> o{" "}
          <strong>Permitir de esta fuente</strong>.
        </li>
        <li>
          Toca <strong>Instalar</strong> (si no regresa sola a esa pantalla, usa el botón atrás). Si Google Play Protect ofrece revisar la app, acepta.
        </li>
        <li>
          Abre Condomia desde su ícono nuevo, entra con tu misma cuenta y toca <strong>Dar permisos</strong>.
        </li>
      </ol>
      <details className="mt-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline">¿Tienes un Samsung y no te deja?</summary>
        <p>
          Entra a <strong>Ajustes › Seguridad y privacidad › Bloqueador automático</strong> y apágalo solo mientras la instalas. Al terminar vuelve a
          encenderlo: la app sigue funcionando.
        </p>
      </details>
    </>
  );
}

/** Dentro de la app: Android no deja que una app se instale sola, así que la descarga pasa por el navegador. */
export function BotonActualizar({ className = "" }: { className?: string }) {
  const [error, setError] = useState(false);
  return (
    <span className={`flex flex-col ${className}`}>
      <button
        type="button"
        onClick={() => {
          const pedido = appCelular()?.actualizar?.();
          if (pedido) pedido.then(() => setError(false)).catch(() => setError(true));
          else setError(true);
        }}
        className={`${BOTON} bg-green px-3 text-tinta-fija`}
      >
        Actualizar
      </button>
      {error && (
        <span role="alert" className="mt-1 text-red">
          No se pudo abrir la descarga. Entra a condomia.mx desde el navegador de tu celular.
        </span>
      )}
    </span>
  );
}

/** Contenido de la pantalla «App para Android», según el equipo donde se abre. */
export function Descargar({ descarga }: { descarga: Descarga }) {
  const equipo = useEquipo();
  const [version, setVersion] = useState<number | null>(null);

  useEffect(() => {
    if (equipo === "app") void appCelular()?.estado().then((e) => setVersion(e.version ?? null)).catch(() => null);
  }, [equipo]);

  if (equipo === null) return <p className="text-sm text-mute">Revisando tu equipo…</p>;
  if (equipo === "app") {
    return version && version < descarga.codigo ? (
      <div className="space-y-3 text-sm">
        <p>Hay una versión nueva. Descárgala e instálala encima de la que tienes. No pierdes nada.</p>
        <BotonActualizar />
        <p className="text-mute">Se abre un momento tu navegador para descargarla.</p>
      </div>
    ) : (
      <p className="text-sm">Ya estás en la app de Condomia. No tienes que hacer nada.</p>
    );
  }
  if (equipo === "apple") {
    return (
      <div className="space-y-2 text-sm">
        <p className="font-semibold">Esta app es solo para Android.</p>
        <p>En iPhone sigue usando Condomia desde su ícono en la pantalla de inicio, con los avisos encendidos.</p>
      </div>
    );
  }
  if (equipo === "otro") {
    return (
      <div className="space-y-2 text-sm">
        <p className="font-semibold">Abre esta pantalla en tu celular Android.</p>
        <p>
          Entra a Condomia en tu celular, toca la campana y luego <strong>Descargar la app para Android</strong>. En la computadora no hay nada que instalar.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <p>Cuando te llamen de la caseta, tu celular suena como una llamada, aunque esté bloqueado. Necesitas Android 8 o más nuevo.</p>
      <a href={descarga.ruta} download className={`${BOTON} w-full bg-green text-tinta-fija`}>
        Descargar ({descarga.megas} MB)
      </a>
      <h2 className="pt-2 text-base font-extrabold">Cómo instalarla</h2>
      <PasosParaInstalar />
      <p>Después puedes quitar el ícono anterior de Condomia y volver a apagar el permiso del paso 3.</p>
      <p className="border-l-4 border-orange pl-3">
        Descárgala solo desde esta pantalla. Si alguien te manda el archivo por WhatsApp o correo, no lo instales.
      </p>
    </div>
  );
}
