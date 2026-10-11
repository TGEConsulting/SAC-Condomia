"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";

/** Lee el QR del pase con la cámara trasera. El QR del residente contiene el código del pase. */
export function Escaner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [activo, setActivo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activo) return;
    let flujo: MediaStream | null = null;
    let cuadro = 0;
    let vivo = true;

    async function iniciar() {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        if (!vivo || !video.current) {
          flujo.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current.srcObject = flujo;
        await video.current.play();
        const lienzo = document.createElement("canvas");
        const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;

        const leer = () => {
          const v = video.current;
          if (!vivo || !v) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            lienzo.width = v.videoWidth;
            lienzo.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
            const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            const codigo = r?.data.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
            if (codigo) {
              vivo = false;
              router.push(`/vigilante/validar?codigo=${encodeURIComponent(codigo)}`);
              return;
            }
          }
          cuadro = requestAnimationFrame(leer);
        };
        cuadro = requestAnimationFrame(leer);
      } catch {
        setError("No se pudo abrir la cámara. Revisa el permiso del navegador o captura el código a mano.");
        setActivo(false);
      }
    }
    iniciar();

    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [activo, router]);

  return (
    <div className="space-y-3">
      {activo ? (
        <>
          <video ref={video} playsInline muted className="aspect-square w-full border-2 border-navy bg-black object-cover" />
          <button
            type="button"
            onClick={() => setActivo(false)}
            className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold"
          >
            Cerrar cámara
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError("");
            setActivo(true);
          }}
          className="min-h-14 w-full border-2 border-navy bg-green text-lg font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]"
        >
          Escanear QR con la cámara
        </button>
      )}
      {error && (
        <p role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
          {error}
        </p>
      )}
    </div>
  );
}
