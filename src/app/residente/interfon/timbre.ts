"use client";

import { useEffect, useState } from "react";

const CICLO_SEG = 2.2;
/** Cuatro notas que alternan y un silencio: [inicio en segundos, frecuencia]. Sonido propio, generado aquí: no hay ningún archivo de audio. */
const NOTAS: [number, number][] = [[0, 784], [0.17, 1046.5], [0.34, 784], [0.51, 1046.5], [0.9, 784], [1.07, 1046.5]];

let audio: AudioContext | null = null;
let tono: AudioBuffer | null = null;
let sonando = false;
/** Ya hubo un toque que dejó listo el sonido. */
let preparado = false;

function contexto() {
  if (typeof AudioContext === "undefined") return null;
  return (audio ??= new AudioContext());
}

/** Un ciclo del timbre, dibujado muestra por muestra. Se repite solo, sin depender de relojes del navegador. */
function dibujar(ctx: AudioContext) {
  const m = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(CICLO_SEG * m), m);
  const datos = buffer.getChannelData(0);
  for (const [inicio, hz] of NOTAS) {
    const desde = Math.floor(inicio * m);
    for (let i = 0; i < 0.3 * m && desde + i < datos.length; i++) {
      const t = i / m;
      const volumen = Math.min(1, t / 0.008) * Math.exp(-9 * t) * Math.min(1, (0.3 - t) / 0.02);
      datos[desde + i] += 0.45 * volumen * (Math.sin(2 * Math.PI * hz * t) + 0.35 * Math.sin(4 * Math.PI * hz * t));
    }
  }
  return buffer;
}

/**
 * Los navegadores no dejan sonar nada hasta que la persona toca la página. Al primer toque en cualquier parte de Condomia
 * se deja listo el sonido, para que la siguiente llamada sí pueda sonar. Al terminar se suspende: no gasta batería.
 */
export function usePrepararTimbre() {
  useEffect(() => {
    const alTocar = () => {
      const ctx = contexto();
      if (!ctx || ctx.state === "running" || (preparado && !sonando)) return;
      void ctx
        .resume()
        .then(() => {
          preparado = true;
          if (!sonando) void ctx.suspend();
        })
        .catch(() => null);
    };
    // «click» además de «pointerdown»: en iPhone solo cuentan algunos de los dos.
    for (const e of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(e, alTocar, { passive: true });
    return () => {
      for (const e of ["pointerdown", "touchend", "click", "keydown"]) document.removeEventListener(e, alTocar);
    };
  }, []);
}

/** Suena y vibra mientras `hasta` (milisegundos) no llegue; con null se calla. Devuelve si el navegador bloqueó el sonido. */
export function useTimbre(hasta: number | null) {
  const [bloqueado, setBloqueado] = useState(false);
  useEffect(() => {
    const resta = hasta === null ? 0 : hasta - Date.now();
    if (resta <= 0) return;
    const vibrar = () => navigator.vibrate?.([400, 200, 400]);
    vibrar();
    const vibracion = setInterval(vibrar, CICLO_SEG * 1000);

    const ctx = contexto();
    let fuente: AudioBufferSourceNode | null = null;
    let revisar: ReturnType<typeof setInterval> | undefined;
    if (ctx) {
      sonando = true;
      tono ??= dibujar(ctx);
      fuente = ctx.createBufferSource();
      fuente.buffer = tono;
      fuente.loop = true;
      fuente.connect(ctx.destination);
      fuente.start();
      // Si está bloqueado, queda en espera y empieza solo en cuanto la persona toque la pantalla.
      void ctx.resume().catch(() => null);
      revisar = setInterval(() => setBloqueado(ctx.state !== "running"), 500);
    }
    const callar = () => {
      clearInterval(vibracion);
      clearInterval(revisar);
      navigator.vibrate?.(0);
      if (!fuente) return;
      sonando = false;
      fuente.stop();
      fuente.disconnect();
      fuente = null;
      setBloqueado(false);
      void ctx?.suspend().catch(() => null);
    };
    const fin = setTimeout(callar, resta);
    return () => {
      clearTimeout(fin);
      callar();
    };
  }, [hasta]);
  return bloqueado;
}
