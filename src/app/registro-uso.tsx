"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { aparatoDelMes, EVENTO_USO, pantallaDeRuta, type GrupoUso } from "@/lib/uso";

/**
 * Avisa a PostHog qué pantalla se abrió. Va directo del navegador a PostHog, sin pasar por el servidor de Condomia.
 * Manda solo lo que se arma aquí abajo: sin cookies, nombre, casa, cuenta, dirección real, clics ni textos.
 * Quien pidió a su navegador que no lo rastreen no se registra.
 */
export function RegistroUso({ llave, destino, condominio, grupo }: { llave: string; destino: string; condominio: string; grupo: GrupoUso }) {
  const ruta = usePathname();
  useEffect(() => {
    const pantalla = pantallaDeRuta(ruta);
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (!pantalla || nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    let aparato: string | null = null;
    try {
      aparato = aparatoDelMes(localStorage);
    } catch {
      /* el navegador no deja guardar nada */
    }
    if (!aparato) return;
    const medio = window.matchMedia("(pointer: coarse)").matches ? "celular" : "computadora";
    fetch(destino, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: llave,
        event: EVENTO_USO,
        distinct_id: aparato,
        // Sin perfil de persona y sin calcular la ciudad a partir de la conexión.
        properties: { $process_person_profile: false, $geoip_disable: true, condominio, grupo, pantalla, medio },
      }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).catch(() => null);
  }, [ruta, llave, destino, condominio, grupo]);
  return null;
}
