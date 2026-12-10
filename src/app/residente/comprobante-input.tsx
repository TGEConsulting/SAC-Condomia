"use client";

import { useRef, useState } from "react";

const MAX = 4 * 1024 * 1024;
const TIPOS = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const LADO = 1600;

/** Reduce una foto en el teléfono (JPG, lado mayor de 1600 px). Devuelve null si el navegador no puede. */
async function reducir(archivo: File): Promise<File | null> {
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
    if (!blob || blob.size >= archivo.size) return null;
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
    if (!TIPOS.includes(f.type)) return marcar("El comprobante debe ser una foto (JPG, PNG o WebP) o un PDF.");
    if (f.type !== "application/pdf" && f.size > 1024 * 1024) {
      el.setCustomValidity("Espera a que termine de prepararse la foto.");
      setNota("Preparando la foto…");
      const menor = await reducir(f);
      el.setCustomValidity("");
      setNota("");
      if (el.files?.[0] !== f) return; // la persona eligió otro archivo mientras tanto
      if (menor) {
        try {
          const dt = new DataTransfer();
          dt.items.add(menor);
          el.files = dt.files;
          f = menor;
          setNota("Foto lista para enviar.");
        } catch {
          /* el navegador no permite sustituir el archivo: se envía el original si cabe */
        }
      }
    }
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
