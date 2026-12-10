"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";

interface Detector {
  detect(origen: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/** Lector nativo del navegador (Android), más rápido y tolerante que jsQR. Si no existe, se usa jsQR. */
function detectorNativo(): Detector | null {
  const Clase = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (!Clase) return null;
  try {
    return new Clase({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

/** Código del pase a partir de lo leído: el QR trae el código, o el enlace del pase (…/pase/CODIGO). */
function codigoDe(texto: string): string {
  const enlace = texto.match(/\/pase\/([A-Za-z0-9]+)/);
  const codigo = (enlace ? enlace[1] : texto).trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return codigo.length >= 4 && codigo.length <= 12 ? codigo : "";
}

function mensajeDe(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : "";
  if (nombre === "NotAllowedError" || nombre === "SecurityError") return "La cámara está bloqueada para esta página. Actívala en los permisos del navegador (candado junto a la dirección) y vuelve a intentar, o captura el código a mano.";
  if (nombre === "NotFoundError" || nombre === "OverconstrainedError") return "Este equipo no tiene una cámara disponible. Captura el código a mano.";
  if (nombre === "NotReadableError" || nombre === "AbortError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar, o captura el código a mano.";
  return "No se pudo abrir la cámara. Revisa el permiso del navegador o captura el código a mano.";
}

const LADO_MAXIMO = 720; // jsQR sobre la imagen completa es lento en teléfonos sencillos
const PAUSA_MS = 120;

/** Lee el QR del pase con la cámara trasera. El QR del residente contiene el código del pase. */
export function Escaner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [activo, setActivo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activo) return;
    let flujo: MediaStream | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;

    async function iniciar() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("sin cámara", "NotFoundError");
        flujo = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (!vivo || !video.current) {
          flujo.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current.srcObject = flujo;
        await video.current.play();
      } catch (e) {
        if (!vivo) return;
        setError(mensajeDe(e));
        setActivo(false);
        return;
      }

      let nativo = detectorNativo();
      const lienzo = document.createElement("canvas");
      const ctx = lienzo.getContext("2d", { willReadFrequently: true });

      const leer = async () => {
        const v = video.current;
        if (!vivo || !v) return;
        let texto = "";
        if (v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth > 0) {
          if (nativo) {
            try {
              texto = (await nativo.detect(v))[0]?.rawValue ?? "";
            } catch {
              nativo = null; // el lector nativo falló en este equipo: se sigue con jsQR
            }
          }
          if (!texto && !nativo && ctx) {
            const escala = Math.min(1, LADO_MAXIMO / Math.max(v.videoWidth, v.videoHeight));
            lienzo.width = Math.round(v.videoWidth * escala);
            lienzo.height = Math.round(v.videoHeight * escala);
            ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
            const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
            texto = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" })?.data ?? "";
          }
        }
        if (!vivo) return;
        const codigo = codigoDe(texto);
        if (codigo) {
          // Se cierra la cámara para que el resultado quede a la vista y el siguiente pase empiece de cero.
          vivo = false;
          navigator.vibrate?.(80);
          setActivo(false);
          router.push(`/vigilante/validar?codigo=${encodeURIComponent(codigo)}`);
          return;
        }
        espera = setTimeout(leer, PAUSA_MS);
      };
      leer();
    }
    iniciar();

    return () => {
      vivo = false;
      clearTimeout(espera);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [activo, router]);

  return (
    <div className="space-y-3">
      {activo ? (
        <>
          <video ref={video} playsInline muted autoPlay className="aspect-square w-full border-2 border-navy bg-black object-cover" />
          <p className="text-center text-sm font-semibold text-mute">Acerca el QR a la cámara hasta que ocupe casi todo el recuadro.</p>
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
          className="min-h-14 w-full touch-manipulation border-2 border-navy bg-green text-lg font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] active:brightness-95"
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
