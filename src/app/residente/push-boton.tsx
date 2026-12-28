"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { aceptarAvisos, alCambiarAvisos, appCelular, avisosAceptados, enIphone, registrarCelular } from "./app-celular";
import { probarAviso, probarTimbreDeApp, quitarSuscripcion } from "./push-acciones";
import { admiteAvisos, avisosActivos, quitarRegistroLocal, registrarAvisos } from "./push-cliente";

/** Activa o desactiva los avisos push en este teléfono. Se oculta si el navegador no los admite o no hay llaves. */
export type EstadoPush = "cargando" | "no_disponible" | "inactivo" | "activo" | "bloqueado";

type Opciones = { soloActivar?: boolean; conPrueba?: boolean; alCambiar?: (estado: EstadoPush) => void };

/** En la app de Condomia para celular los avisos no son del navegador: los da la app, con sus propios permisos. */
export function PushBoton(o: Opciones) {
  // La página se dibuja primero en el servidor, que no sabe si está dentro de la app.
  const enApp = useSyncExternalStore(sinCambios, () => !!appCelular(), () => null);
  if (enApp === null) return null;
  return enApp ? <AvisosDeApp conPrueba={o.conPrueba} /> : <AvisosDeNavegador {...o} />;
}
const sinCambios = () => () => {};

/** Lo que hay que saber antes de activar los avisos de la app para celular. */
export const AvisosPorGoogle = () => (
  <p className="mt-2 text-xs text-mute">
    Tus avisos pasan cifrados por {enIphone() ? "Apple" : "Google"}, que no puede leerlos.{" "}
    <Link href="/privacidad" className="font-semibold underline">
      Aviso de privacidad
    </Link>
  </p>
);

function AvisosDeApp({ conPrueba }: { conPrueba?: boolean }) {
  const [activos, setActivos] = useState<boolean | null>(null);
  const [aceptados, setAceptados] = useState(false);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const revisar = async () => {
      const [estado, registro] = await Promise.all([appCelular()?.estado().catch(() => null), registrarCelular()]);
      setAceptados(avisosAceptados());
      setActivos(!!estado?.avisos && !!registro);
    };
    void revisar();
    return alCambiarAvisos(revisar);
  }, []);

  async function activar() {
    aceptarAvisos();
    setAceptados(true);
    const estado = await appCelular()?.pedirAvisos().catch(() => null);
    setActivos(!!estado?.avisos && !!(await registrarCelular()));
  }

  async function probar() {
    setMsg("");
    setOcupado(true);
    try {
      const registro = await registrarCelular();
      const r = registro ? await probarTimbreDeApp(registro) : "error";
      setMsg(r === "enviado" ? "Cierra Condomia y bloquea tu celular: va a sonar en unos 15 segundos." : "No se pudo enviar la prueba. Cierra Condomia, ábrela y vuelve a intentar.");
    } catch {
      setMsg("No se pudo enviar la prueba. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  if (activos === null) return null;
  const boton = "min-h-11 w-full touch-manipulation border-2 border-navy bg-surface font-extrabold disabled:opacity-60";
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{activos ? "Los avisos están activos en este celular." : "Este celular todavía no recibe avisos de Condomia."}</p>
      {aceptados ? (
        <button type="button" onClick={() => void appCelular()?.ajustes().catch(() => null)} className={boton}>
          Permisos y timbre de este celular
        </button>
      ) : (
        <>
          <AvisosPorGoogle />
          <button type="button" onClick={activar} className={boton}>
            Activar avisos en este celular
          </button>
        </>
      )}
      {conPrueba && activos && (
        <button type="button" onClick={probar} disabled={ocupado} aria-busy={ocupado} className={boton}>
          Probar el aviso de la caseta
        </button>
      )}
      {msg && <p role="status" className="rounded-lg bg-green-soft p-3">{msg}</p>}
    </div>
  );
}

function AvisosDeNavegador({ soloActivar = false, conPrueba = false, alCambiar }: Opciones) {
  const [estado, setEstado] = useState<EstadoPush>("cargando");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [prueba, setPrueba] = useState(false);

  useEffect(() => {
    (async () => {
      if (!admiteAvisos()) return setEstado("no_disponible");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      try {
        setEstado((await avisosActivos()) ? "activo" : "inactivo");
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
      if (await registrarAvisos()) setEstado("activo");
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
      const direccion = await quitarRegistroLocal();
      if (direccion) await quitarSuscripcion(direccion);
      setPrueba(false);
      setEstado("inactivo");
    } catch {
      setMsg("No se pudo desactivar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  async function probar() {
    setMsg("");
    setPrueba(false);
    setOcupado(true);
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      const resultado = sub ? await probarAviso(sub.endpoint) : "caducado";
      if (resultado === "enviado") setPrueba(true);
      else if (resultado === "caducado") {
        await quitarRegistroLocal();
        setEstado("inactivo");
        setMsg("Este teléfono ya no estaba recibiendo avisos. Actívalos de nuevo.");
      } else setMsg("No se pudo enviar la prueba. Inténtalo de nuevo.");
    } catch {
      setMsg("No se pudo enviar la prueba. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  if (estado === "cargando" || estado === "no_disponible") return null;
  if (soloActivar && estado !== "inactivo" && !(conPrueba && estado === "activo")) return null;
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
          {conPrueba && (
            <button type="button" onClick={probar} disabled={ocupado} aria-busy={ocupado} className="min-h-11 w-full touch-manipulation border-2 border-navy bg-surface font-extrabold disabled:opacity-60">
              Probar el aviso de la caseta
            </button>
          )}
          {prueba && (
            <div role="status" className="space-y-1 rounded-lg bg-green-soft p-3">
              <p className="font-extrabold">Ya salió un aviso. Cierra Condomia: el segundo llega en unos 15 segundos.</p>
              <p>¿Llegó sin sonido? En Android, mantén presionado el aviso, entra a sus ajustes y elige un sonido largo. En iPhone: Ajustes › Notificaciones › Condomia › Sonidos.</p>
              <p>¿No llegó? Revisa que el teléfono permita las notificaciones de Condomia y que no esté en No molestar.</p>
            </div>
          )}
          {!soloActivar && (
            <button type="button" onClick={desactivar} disabled={ocupado} aria-busy={ocupado} className="min-h-11 w-full touch-manipulation rounded-lg border border-mute bg-surface font-extrabold disabled:opacity-60">
              Desactivar
            </button>
          )}
        </>
      )}
      {msg && <p role="alert" className="text-red">{msg}</p>}
    </div>
  );
}
