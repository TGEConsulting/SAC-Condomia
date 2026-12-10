"use client";

import { useEffect, useState } from "react";
import { guardarSuscripcion, quitarSuscripcion } from "./push-acciones";

const LLAVE = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function aBytes(base64: string) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Activa o desactiva los avisos push en este teléfono. Se oculta si el navegador no los admite o no hay llaves. */
export type EstadoPush = "cargando" | "no_disponible" | "inactivo" | "activo" | "bloqueado";

export function PushBoton({ soloActivar = false, alCambiar }: { soloActivar?: boolean; alCambiar?: (estado: EstadoPush) => void }) {
  const [estado, setEstado] = useState<EstadoPush>("cargando");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    (async () => {
      if (!LLAVE || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setEstado("no_disponible");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        setEstado(sub ? "activo" : "inactivo");
      } catch {
        setEstado("no_disponible");
      }
    })();
  }, []);

  // Avisa al contenedor (por ejemplo, la tarjeta de invitación) para que se oculte al activar o bloquear los avisos.
  useEffect(() => {
    alCambiar?.(estado);
  }, [estado, alCambiar]);

  async function activar() {
    setMsg("");
    setOcupado(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") return setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(LLAVE) });
      const ok = await guardarSuscripcion(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
      if (ok) setEstado("activo");
      else setMsg("No se pudo guardar la suscripción. Inténtalo de nuevo.");
    } catch {
      setMsg("No se pudo activar. En iPhone, primero agrega la app a la pantalla de inicio.");
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setMsg("");
    setOcupado(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await quitarSuscripcion(sub.endpoint);
        await sub.unsubscribe();
      }
      setEstado("inactivo");
    } catch {
      setMsg("No se pudo desactivar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  if (estado === "cargando" || estado === "no_disponible") return null;
  if (soloActivar && estado !== "inactivo") return null;
  return (
    <div className="space-y-2 text-sm">
      {estado === "bloqueado" && <p className="text-mute">Los avisos están bloqueados en este navegador. Actívalos en los permisos del sitio.</p>}
      {estado === "inactivo" && (
        <button type="button" onClick={activar} disabled={ocupado} aria-busy={ocupado} className="min-h-11 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija disabled:opacity-60">
          {ocupado ? "Activando…" : "Activar avisos en este teléfono"}
        </button>
      )}
      {estado === "activo" && (
        <>
          <p className="font-semibold">Los avisos están activos en este teléfono.</p>
          <button type="button" onClick={desactivar} disabled={ocupado} aria-busy={ocupado} className="min-h-11 w-full touch-manipulation rounded-lg border border-mute bg-surface font-extrabold disabled:opacity-60">
            {ocupado ? "Desactivando…" : "Desactivar"}
          </button>
        </>
      )}
      {msg && <p role="alert" className="text-red">{msg}</p>}
    </div>
  );
}
