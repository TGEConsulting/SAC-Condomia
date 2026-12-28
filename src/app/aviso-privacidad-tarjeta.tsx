"use client";

import { useState } from "react";
import { cerrarAvisoPrivacidad } from "./aviso-privacidad-acciones";

/** Tarjeta con el resumen del cambio. Al cerrarla desaparece de inmediato; si no se pudo guardar, vuelve a salir al entrar de nuevo. */
export function TarjetaPrivacidad({ fecha, correo }: { fecha: string; correo: string }) {
  const [cerrada, setCerrada] = useState(false);
  if (cerrada) return null;

  function cerrar() {
    setCerrada(true);
    cerrarAvisoPrivacidad().catch(() => null);
  }

  return (
    <section aria-labelledby="titulo-privacidad" className="mb-4 max-w-2xl border-2 border-navy bg-surface p-4 text-sm">
      <h2 id="titulo-privacidad" className="text-base font-extrabold">
        Actualizamos el aviso de privacidad
      </h2>
      <p className="mt-1">La versión vigente es del {fecha}. Esto es lo nuevo:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>
          <strong>Interfón de caseta, si tu condominio lo usa:</strong> guardamos las llamadas y los mensajes entre la caseta y tu casa, escritos o de voz, y
          las reglas que tu casa elige. Los mensajes se conservan 90 días. No usa ni muestra tu teléfono.
        </li>
        <li>
          <strong>Voz del interfón, si tu condominio la usa:</strong> si en tu casa no contestaron una llamada de la caseta o
          dijeron que no, o si la caseta la canceló, puedes llamarle en los siguientes 30 minutos. Usamos tu micrófono solo desde que contestas, o desde que la caseta te
          contesta, hasta que cuelgas. No grabamos ni guardamos lo que se habla.
        </li>
        <li>
          <strong>App para Android, si la instalas:</strong> tus avisos llegan por Firebase, de Google. Van cifrados y Google no puede leerlos.
        </li>
        <li>
          <strong>Convenios de pago, si pides uno:</strong> guardamos el plan, tu firma y desde dónde firmaste.
        </li>
        <li>
          <strong>Repartidores, si tu condominio los registra:</strong> la caseta anota su nombre y su placa y toma foto de su INE, que solo ve la
          administración.
        </li>
        <li>
          <strong>Estadísticas de uso, si tu condominio las enciende:</strong> contamos qué pantallas se abren, sin tu nombre ni tu casa. Dentro de
          la aplicación solo las ve el Presidente.
        </li>
        <li>
          <strong>Vigilancia:</strong> el aviso ahora detalla qué ve el vigilante.
        </li>
      </ul>
      <p className="mt-2">
        ¿Dudas? Escribe a{" "}
        <a href={`mailto:${correo}`} className="break-all underline">
          {correo}
        </a>
        .
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={cerrar} className="min-h-11 flex-1 border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">
          Entendido
        </button>
        <a href="/privacidad" target="_blank" rel="noopener" className="inline-flex min-h-11 flex-1 items-center justify-center border-2 border-navy bg-surface px-4 text-center font-extrabold">
          Leer el aviso completo
        </a>
      </div>
    </section>
  );
}
