"use client";

import { useRef, useState } from "react";
import { BYTES_TIPO, tipoReal } from "@/lib/tipo-archivo";

const MAX = 4 * 1024 * 1024;
const LADO = 1600;

/** Convierte una foto a JPG en el teléfono (lado mayor de 1600 px). Devuelve null si el navegador no puede o si, sin `siempre`, no queda más ligera. */
async function reducir(archivo: File, siempre = false): Promise<File | null> {
  try {
    const img = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO / Math.max(img.width, img.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.82));
    if (!blob || (!siempre && blob.size >= archivo.size)) return null;
    return new File([blob], "comprobante.jpg", { type: "image/jpeg" });
  } catch {
    return null;
  }
}

/**
 * Comprobante de pago (foto o PDF, máx. 4 MB). Revisa el archivo en el teléfono antes de enviar:
 * una foto pesada se reduce sola y, si aun así no cabe, el formulario no se envía y lo dice junto al campo.
 */
export function ComprobanteInput({ name = "comprobante" }: { name?: string }) {
  const campo = useRef<HTMLInputElement>(null);
  const [fallo, setFallo] = useState("");
  const [nota, setNota] = useState("");

  async function elegir() {
    const el = campo.current;
    if (!el) return;
    const marcar = (m: string) => {
      el.setCustomValidity(m);
      setFallo(m);
    };
    marcar("");
    setNota("");
    let f = el.files?.[0];
    if (!f) return;
    const elegido = f;
    el.setCustomValidity("Espera a que termine de revisarse el archivo.");
    let tipo: ReturnType<typeof tipoReal>;
    try {
      tipo = tipoReal(new Uint8Array(await f.slice(0, BYTES_TIPO).arrayBuffer()));
    } catch {
      // Pasa con archivos que siguen en la nube (Google Fotos, Drive) y no se han bajado al teléfono
      if (el.files?.[0] === elegido) marcar("El teléfono no pudo abrir ese archivo. Descárgalo primero o usa una captura de pantalla.");
      return;
    }
    if (el.files?.[0] !== elegido) return; // la persona eligió otro archivo mientras tanto
    el.setCustomValidity("");
    if (tipo !== "application/pdf" && (!tipo || f.size > 1024 * 1024)) {
      el.setCustomValidity("Espera a que termine de prepararse la foto.");
      setNota("Preparando la foto…");
      // Un formato distinto (HEIC, AVIF, GIF) se convierte a JPG si el teléfono sabe leerlo
      const menor = await reducir(f, !tipo);
      if (el.files?.[0] !== elegido) return;
      el.setCustomValidity("");
      setNota("");
      if (menor) {
        try {
          const dt = new DataTransfer();
          dt.items.add(menor);
          el.files = dt.files;
          f = menor;
          tipo = "image/jpeg";
          setNota("Foto lista para enviar.");
        } catch {
          /* el navegador no permite sustituir el archivo: se envía el original si cabe */
        }
      }
    }
    if (!tipo) return marcar("No pudimos leer ese archivo. Elige una foto (JPG, PNG o WebP), una captura de pantalla o un PDF.");
    if (f.size > MAX) marcar(`El comprobante pesa ${(f.size / 1024 / 1024).toFixed(1)} MB y el máximo es 4 MB. Elige una foto más ligera o una captura de pantalla.`);
  }

  return (
    <div>
      <label className="block font-semibold">
        Comprobante de pago <span aria-hidden>*</span>
        <span className="block text-xs font-normal text-mute">Foto o PDF, máximo 4 MB.</span>
        <input
          ref={campo}
          name={name}
          type="file"
          required
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={elegir}
          aria-describedby="comprobante-ayuda"
          className="mt-1 block min-h-11 w-full border-2 border-navy bg-surface p-2 text-sm"
        />
      </label>
      <p id="comprobante-ayuda" role={fallo ? "alert" : "status"} className={`mt-1 text-sm ${fallo ? "font-semibold text-red" : "text-mute"}`}>
        {fallo || nota}
      </p>
    </div>
  );
}
