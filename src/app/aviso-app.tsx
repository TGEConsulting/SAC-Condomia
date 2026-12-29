"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AvisosPorGoogle, PushBoton, type EstadoPush } from "@/app/residente/push-boton";
import { aceptarAvisos, alCambiarAvisos as alCambiarEnApp, appCelular, avisosAceptados, registrarCelular } from "@/app/residente/app-celular";
import { admiteAvisos, avisosActivos } from "@/app/residente/push-cliente";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const DESCARTE = "app:aviso-descartado";
const DESCARTE_CALLADO = "app:callado-descartado";
const SIETE_DIAS = 7 * 86400000;
const ESPERA_MANUAL_MS = 4000;

/** ¿Tocó «Ahora no» en esta tarjeta hace menos de siete días? */
function descartada(clave: string): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(clave) ?? 0) < SIETE_DIAS;
  } catch {
    return false; // sin almacenamiento: se muestra siempre
  }
}

/**
 * Invita a instalar la aplicación y, ya instalada, a activar los avisos en el teléfono.
 * Android/Chrome: botón «Instalar» (usa el aviso del navegador). iPhone/iPad: instrucciones de «Agregar a pantalla de inicio»,
 * porque Safari no permite instalar desde un botón, y porque en iPhone los avisos solo funcionan con la app instalada.
 * Dentro de la app de Condomia para celular no hay nada que instalar: explica por dónde pasan los avisos y pide los permisos que
 * falten. El celular se registra en Firebase hasta que la persona toca el botón de esa tarjeta, no antes.
 * Con todo permitido, avisa si el celular está en silencio o sin volumen: la app respeta eso y la llamada no se oiría.
 * `timbre`: a esta persona la puede llamar la caseta o, si es la caseta, una casa.
 */
export function AvisoApp({ timbre = false, caseta = false }: { timbre?: boolean; caseta?: boolean }) {
  const [modo, setModo] = useState<"nada" | "android" | "ios" | "avisos" | "manual" | "celular" | "callado">("nada");
  const [callado, setCallado] = useState("");
  const evento = useRef<EventoInstalar | null>(null);

  useEffect(() => {
    // Se decide después del primer dibujo: depende del navegador y del dispositivo.
    const mostrar = (m: typeof modo) => queueMicrotask(() => setModo(m));
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const app = appCelular();
    if (app) void registrarCelular();
    // Además repone en la base el registro de este teléfono si se perdió: sin él no llega ningún aviso.
    else if (admiteAvisos()) avisosActivos().catch(() => null);
    else if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (app) {
      // También al volver de los ajustes del celular: si ya aceptó y dio los permisos, la tarjeta se quita.
      const revisar = () => {
        if (document.visibilityState !== "visible") return;
        app
          .estado()
          .then((e) => {
            const listo = avisosAceptados() && (timbre ? e.timbre : e.avisos);
            const mudo = timbre && avisosAceptados() && e.avisos && e.callado;
            setCallado(mudo || "");
            setModo(!listo && !descartada(DESCARTE) ? "celular" : mudo && !descartada(DESCARTE_CALLADO) ? "callado" : "nada");
          })
          .catch(() => null);
      };
      revisar();
      return alCambiarEnApp(revisar);
    }
    if (descartada(DESCARTE)) return;
    if (standalone) {
      // Instalada: si el teléfono admite avisos y aún no se activan, se invita a activarlos.
      if (admiteAvisos() && Notification.permission === "default") mostrar("avisos");
      return;
    }
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) {
      mostrar("ios");
      return;
    }
    const alInstalar = (e: Event) => {
      e.preventDefault();
      evento.current = e as EventoInstalar;
      setModo("android");
    };
    const instalada = () => setModo("nada");
    window.addEventListener("beforeinstallprompt", alInstalar);
    window.addEventListener("appinstalled", instalada);
    // Algunos teléfonos (por ejemplo Chrome en Xiaomi/Redmi) nunca ofrecen el botón de instalar:
    // si el navegador no lo ofrece en unos segundos, se explican los pasos para hacerlo a mano.
    const movil = /Android/i.test(ua) || (navigator.maxTouchPoints > 1 && window.innerWidth < 820);
    const espera = movil ? setTimeout(() => !evento.current && setModo((m) => (m === "nada" ? "manual" : m)), ESPERA_MANUAL_MS) : undefined;
    return () => {
      clearTimeout(espera);
      window.removeEventListener("beforeinstallprompt", alInstalar);
      window.removeEventListener("appinstalled", instalada);
    };
  }, [timbre]);

  // Al activar los avisos (o si el teléfono los bloquea o no los admite) la tarjeta ya no tiene nada que ofrecer.
  const alCambiarAvisos = useCallback((estado: EstadoPush) => {
    if (estado === "activo" || estado === "bloqueado" || estado === "no_disponible") setModo("nada");
  }, []);

  function descartar() {
    try {
      localStorage.setItem(modo === "callado" ? DESCARTE_CALLADO : DESCARTE, String(Date.now()));
    } catch {
      /* se ignora */
    }
    setModo("nada");
  }

  async function permitirEnCelular() {
    const app = appCelular();
    aceptarAvisos();
    // Si ya tenía los permisos no hay ajustes que abrir: la tarjeta se quita sola.
    if (timbre) return void app?.estado().then((e) => (e.timbre ? undefined : app.ajustes())).catch(() => null);
    const r = await app?.pedirAvisos().catch(() => null);
    if (r?.avisos) setModo("nada");
  }

  async function instalar() {
    const e = evento.current;
    if (!e) return;
    await e.prompt();
    const { outcome } = await e.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    evento.current = null;
    if (outcome === "accepted") setModo("nada");
    else descartar();
  }

  if (modo === "nada") return null;
  return (
    <section role="region" aria-label="Instalar la aplicación" className="border-2 border-navy bg-green-soft p-4 text-sm">
      {modo === "android" && (
        <>
          <p className="font-extrabold">Instala Condomia en tu teléfono</p>
          <p className="mt-1">Entra con un toque y recibe avisos de visitas, paquetes, cuotas y comunicados.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={instalar} className="min-h-11 flex-1 border-2 border-navy bg-green font-extrabold text-tinta-fija">
              Instalar
            </button>
            <button type="button" onClick={descartar} className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">
              Ahora no
            </button>
          </div>
        </>
      )}
      {modo === "ios" && (
        <>
          <p className="font-extrabold">Instala Condomia en tu iPhone</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>
              Abre esta página en <strong>Safari</strong>.
            </li>
            <li>
              Toca el botón <strong>Compartir</strong> (el cuadro con una flecha hacia arriba).
            </li>
            <li>
              Elige <strong>«Agregar a pantalla de inicio»</strong> y confirma.
            </li>
            <li>Abre Condomia desde su ícono y activa los avisos.</li>
          </ol>
          <p className="mt-2 text-xs text-mute">En iPhone los avisos solo funcionan con la app instalada.</p>
          <button type="button" onClick={descartar} className="mt-3 min-h-11 w-full border-2 border-navy bg-surface font-extrabold">
            Entendido
          </button>
        </>
      )}
      {modo === "manual" && (
        <>
          <p className="font-extrabold">Instala Condomia en tu teléfono</p>
          <p className="mt-1">Tu navegador no mostró el botón de instalar. Hazlo a mano:</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>
              Abre esta página en <strong>Google Chrome</strong> (no en el navegador de la marca del teléfono).
            </li>
            <li>
              Toca el menú <strong>⋮</strong> de arriba a la derecha.
            </li>
            <li>
              Elige <strong>«Agregar a pantalla principal»</strong> o <strong>«Instalar aplicación»</strong> y confirma.
            </li>
          </ol>
          <p className="mt-2 text-xs text-mute">
            En Xiaomi o Redmi, si el ícono no aparece: Ajustes → Aplicaciones → Chrome → Otros permisos → activa «Accesos directos en pantalla de inicio» y repite los pasos.
          </p>
          <button type="button" onClick={descartar} className="mt-3 min-h-11 w-full border-2 border-navy bg-surface font-extrabold">
            Entendido
          </button>
        </>
      )}
      {modo === "celular" && (
        <>
          <p className="font-extrabold">{timbre ? (caseta ? "Que suene cuando llame una casa" : "Que suene cuando llamen de la caseta") : "Activa los avisos"}</p>
          <p className="mt-1">{timbre ? "Dale a Condomia los permisos para sonar como una llamada, aunque la app esté cerrada, y para que puedas hablar." : "Entérate al instante aunque la app esté cerrada."}</p>
          <AvisosPorGoogle />
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={permitirEnCelular} className="min-h-11 flex-1 border-2 border-navy bg-green font-extrabold text-tinta-fija">
              {timbre ? "Dar permisos" : "Activar avisos"}
            </button>
            <button type="button" onClick={descartar} className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">
              Ahora no
            </button>
          </div>
        </>
      )}
      {modo === "callado" && (
        <>
          <p className="font-extrabold">{caseta ? "No vas a oír cuando llame una casa" : "No vas a oír cuando llame la caseta"}</p>
          <p className="mt-1">{callado}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void appCelular()?.ajustes().catch(() => null)} className="min-h-11 flex-1 border-2 border-navy bg-green font-extrabold text-tinta-fija">
              Revisar el sonido
            </button>
            <button type="button" onClick={descartar} className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">
              Ahora no
            </button>
          </div>
        </>
      )}
      {modo === "avisos" && (
        <>
          <p className="font-extrabold">Activa los avisos</p>
          <p className="mt-1 mb-3">Entérate al instante de visitas, paquetes, cuotas y comunicados.</p>
          <PushBoton soloActivar alCambiar={alCambiarAvisos} />
          <button type="button" onClick={descartar} className="mt-2 min-h-11 w-full text-sm font-semibold underline">
            Ahora no
          </button>
        </>
      )}
    </section>
  );
}
