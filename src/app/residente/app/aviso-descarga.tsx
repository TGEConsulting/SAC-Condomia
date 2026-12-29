"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, Smartphone } from "lucide-react";
import { Enlace as Link } from "@/app/enlace";
import type { Descarga } from "@/lib/app-android";
import { appCelular } from "../app-celular";
import { modeloDelCelular } from "../push-cliente";
import { appEnEsteCelular } from "./acciones";
import { BOTON, BotonActualizar, PasosParaInstalar } from "./descargar";
import { useEquipo } from "./equipo";

const DESCARTE = "app:descarga-descartada";
const SIETE_DIAS = 7 * 86400000;

const guardado = () => {
  try {
    return Number(localStorage.getItem(DESCARTE) ?? 0);
  } catch {
    return 0;
  }
};

const PARA_QUE = {
  casa: "Cuando te llamen de la caseta, tu celular suena como una llamada, aunque esté bloqueado.",
  caseta: "Cuando una casa te llame, este celular suena como una llamada, aunque esté bloqueado.",
  otros: "Entra con un toque y recibe tus avisos aunque Condomia esté cerrada.",
  reportes: "Entra con un toque a los reportes y descarga los Excel en tu celular.",
};

/**
 * Aviso arriba de las pantallas de cada rol con el botón para descargar la app de Android. Mientras se ve, guarda lugar al de
 * instalar Condomia desde el navegador (`children`), que sigue montado porque escucha un evento que solo ocurre una vez.
 * Dentro de la app solo sale si hay una versión más nueva.
 */
export function AvisoDescarga({ descarga, para = "casa", children }: { descarga: Descarga | null; para?: keyof typeof PARA_QUE; children?: React.ReactNode }) {
  const equipo = useEquipo();
  const enSuPantalla = usePathname() === "/residente/app"; // ahí ya están el botón y los pasos
  const [modo, setModo] = useState<"nada" | "descargar" | "pasos" | "actualizar">("nada");

  useEffect(() => {
    if (!descarga || Date.now() - guardado() < SIETE_DIAS) return;
    let vigente = true;
    const mostrar = (m: typeof modo) => vigente && setModo((antes) => (antes === "nada" ? m : antes));
    if (equipo === "app") {
      void appCelular()
        ?.estado()
        .then((e) => e.version && e.version < descarga.codigo && mostrar("actualizar"))
        .catch(() => null);
    } else if (equipo === "android") {
      // En la etapa de prueba sale siempre: quien prueba ya tiene otra versión de la app.
      const usa = descarga.prueba ? Promise.resolve(false) : modeloDelCelular().then(appEnEsteCelular);
      void usa.then((ya) => !ya && mostrar("descargar")).catch(() => null);
    }
    return () => {
      vigente = false;
    };
  }, [descarga, equipo]);

  function cerrar() {
    try {
      localStorage.setItem(DESCARTE, String(Date.now()));
    } catch {
      /* sin almacenamiento volverá a salir */
    }
    setModo("nada");
  }

  if (!descarga) return children;
  const visible = modo !== "nada" && !enSuPantalla;
  return (
    <>
      {visible && (
        <section aria-labelledby="titulo-descarga" className="border-2 border-navy bg-green-soft p-4 text-sm">
          {modo === "actualizar" && (
            <>
              <h2 id="titulo-descarga" className="text-base font-extrabold">Hay una versión nueva de la app</h2>
              <p className="mt-1">Descárgala e instálala encima de la que tienes. No pierdes nada.</p>
              <div className="mt-3 flex gap-2">
                <BotonActualizar className="flex-1" />
                <button type="button" onClick={cerrar} className={`${BOTON} bg-surface px-3`}>
                  Ahora no
                </button>
              </div>
            </>
          )}
          {modo === "descargar" && (
            <>
              <h2 id="titulo-descarga" className="text-base font-extrabold">Descarga la app de Condomia para Android</h2>
              <p className="mt-1">{PARA_QUE[para]}</p>
              <div className="mt-3 flex gap-2">
                <a href={descarga.ruta} download onClick={() => setTimeout(() => setModo("pasos"), 400)} className={`${BOTON} flex-1 bg-green text-tinta-fija`}>
                  Descargar
                </a>
                <button type="button" onClick={cerrar} className={`${BOTON} bg-surface px-3`}>
                  Ahora no
                </button>
              </div>
              <p className="mt-2 text-xs text-mute">
                Pesa {descarga.megas} MB.{" "}
                {para === "casa" && (
                  <Link href="/residente/app" className="font-semibold underline">
                    Ver los pasos
                  </Link>
                )}
              </p>
            </>
          )}
          {modo === "pasos" && (
            <>
              <h2 id="titulo-descarga" className="text-base font-extrabold">Ya se está descargando. Sigue instalarla</h2>
              <PasosParaInstalar />
              <div className="mt-3 flex gap-2">
                <a href={descarga.ruta} download className={`${BOTON} flex-1 bg-surface px-3`}>
                  Descargar otra vez
                </a>
                <button type="button" onClick={cerrar} className={`${BOTON} flex-1 bg-green text-tinta-fija`}>
                  Listo
                </button>
              </div>
            </>
          )}
        </section>
      )}
      <div hidden={enSuPantalla || modo === "descargar" || modo === "pasos"} className="empty:hidden">
        {children}
      </div>
    </>
  );
}

/** Para quien cerró el aviso o quiere volver a ver los pasos. */
export function EnlaceDescarga() {
  const equipo = useEquipo();
  if (equipo !== "android") return null;
  return (
    <Link href="/residente/app" className="mt-3 flex min-h-11 touch-manipulation items-center gap-3 border-2 border-navy bg-surface px-3 text-sm font-extrabold">
      <Smartphone size={20} aria-hidden className="shrink-0" />
      <span className="flex-1">Descargar la app para Android</span>
      <ChevronRight size={18} aria-hidden className="shrink-0" />
    </Link>
  );
}
