"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const MAX = 1280;

async function reducir(archivo: File): Promise<Blob> {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, MAX / Math.max(img.width, img.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * escala);
  lienzo.height = Math.round(img.height * escala);
  lienzo.getContext("2d")!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, fallo) =>
    lienzo.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la imagen"))), "image/jpeg", 0.8),
  );
}

const TIPO_EXT = { jpg: "image/jpeg", png: "image/png", pdf: "application/pdf" } as const;

async function subir(blob: Blob, condominioId: string, carpeta: string, ext: keyof typeof TIPO_EXT, bucket = "evidencias") {
  const ruta = `${condominioId}/${carpeta}/${crypto.randomUUID()}.${ext}`;
  const { error } = await createClient()
    .storage.from(bucket)
    .upload(ruta, blob, { contentType: TIPO_EXT[ext] });
  if (error) throw error;
  return ruta;
}

/**
 * Impide enviar el formulario mientras `mensaje` tenga texto (foto subiendo, firma sin guardar):
 * el navegador detiene el envío y muestra el aviso junto al campo.
 */
function BloqueoEnvio({ mensaje, alDetener }: { mensaje: string; alDetener?: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.setCustomValidity(mensaje);
  }, [mensaje]);
  // `alDetener` avisa que el navegador detuvo el envío aquí, para dejar el motivo escrito junto al campo (el globo del navegador dura poco).
  return <input ref={ref} aria-hidden tabIndex={-1} className="sr-only" defaultValue="" onInvalid={alDetener} />;
}

/**
 * Foto desde cámara o galería, reducida en el dispositivo. Deja la ruta en un input oculto `name`.
 * Con `pdf`, también acepta un PDF (hasta 8 MB), que se sube tal cual.
 */
export function FotoInput({
  name,
  condominioId,
  carpeta,
  etiqueta = "Foto",
  bucket = "evidencias",
  camara = true,
  obligatoria,
  pdf = false,
}: {
  name: string;
  condominioId: string;
  carpeta: string;
  etiqueta?: string;
  bucket?: string;
  /** Aviso que detiene el envío mientras no haya foto (por ejemplo «Toma la foto de la INE»). */
  obligatoria?: string;
  /** false: abre la galería en lugar de la cámara. */
  camara?: boolean;
  /** Acepta también PDF (facturas). El selector deja elegir cámara, galería o archivo. */
  pdf?: boolean;
}) {
  const [ruta, setRuta] = useState("");
  const [estado, setEstado] = useState<"" | "subiendo" | "listo" | "error">("");
  const [vista, setVista] = useState("");
  const [esPdf, setEsPdf] = useState(false);
  const [detalle, setDetalle] = useState("");
  const [detenido, setDetenido] = useState(false); // se intentó enviar sin la foto obligatoria
  const oculto = useRef<HTMLInputElement>(null);

  // Avisa al formulario cuando la foto ya quedó guardada (lo usa el envío automático de la visita sin QR).
  useEffect(() => {
    if (ruta) oculto.current?.dispatchEvent(new CustomEvent("foto-lista", { bubbles: true }));
  }, [ruta]);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setEstado("subiendo");
    setDetalle("");
    try {
      if (pdf && f.type === "application/pdf") {
        if (f.size > 8 * 1024 * 1024) throw new Error("El PDF pesa más de 8 MB.");
        setRuta(await subir(f, condominioId, carpeta, "pdf", bucket));
        setVista("");
        setEsPdf(true);
        setEstado("listo");
        return;
      }
      setEsPdf(false);
      let blob: Blob;
      try {
        blob = await reducir(f);
      } catch {
        // Si el navegador no puede reducirla, se sube tal cual cuando es JPG o PNG de tamaño razonable
        if ((f.type === "image/jpeg" || f.type === "image/png") && f.size <= 5 * 1024 * 1024) blob = f;
        else throw new Error(`Formato no compatible (${f.type || "desconocido"}, ${Math.round(f.size / 1024)} KB). Usa JPG o PNG${pdf ? " o PDF" : ""}.`);
      }
      setRuta(await subir(blob, condominioId, carpeta, blob.type === "image/png" ? "png" : "jpg", bucket));
      setVista(URL.createObjectURL(blob));
      setEstado("listo");
    } catch (err) {
      console.error("Error al subir la foto", err);
      setRuta("");
      setDetalle(err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : "Error desconocido");
      setEstado("error");
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold">
        {etiqueta}
        <input
          type="file"
          accept={pdf ? "image/*,application/pdf" : "image/*"}
          {...(camara && !pdf ? { capture: "environment" as const } : {})}
          onChange={elegir}
          className="mt-1 block min-h-11 w-full border-2 border-navy bg-surface p-2 text-sm"
        />
      </label>
      <input ref={oculto} type="hidden" name={name} value={ruta} />
      <BloqueoEnvio mensaje={estado === "subiendo" ? "Espera a que termine de subir la foto." : !ruta && obligatoria ? obligatoria : ""} alDetener={() => setDetenido(true)} />
      {detenido && !ruta && obligatoria && estado !== "subiendo" && estado !== "error" && (
        <p role="alert" className="text-sm font-semibold text-red">{obligatoria}</p>
      )}
      {pdf && estado === "" && <p className="text-xs text-mute">Foto o PDF (hasta 8 MB).</p>}
      {estado === "subiendo" && <p role="status" className="text-sm font-semibold text-mute">Subiendo… espera antes de enviar.</p>}
      {estado === "listo" && <p role="status" className="text-sm font-semibold">{esPdf ? "✓ PDF listo. Para cambiarlo, elige otro archivo." : "✓ Foto lista. Para cambiarla, toma otra."}</p>}
      {estado === "error" && (
        <p role="alert" className="text-sm font-semibold text-red">
          No se pudo subir {pdf ? "el archivo" : "la foto"}. Intenta de nuevo.
          {detalle && <span className="mt-1 block text-xs font-normal">Detalle técnico: {detalle}</span>}
        </p>
      )}
      {estado === "listo" && vista && !esPdf && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vista} alt="Vista previa" className="max-h-40 border-2 border-navy" />
      )}
    </div>
  );
}

const TIPOS_ARCHIVO: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Documento en PDF o imagen (hasta 8 MB), sin reducir. Deja la ruta en un input oculto `name`; vacío si no se eligió nada. */
export function ArchivoInput({ name, condominioId, carpeta, etiqueta, actual }: { name: string; condominioId: string; carpeta: string; etiqueta: string; actual?: string | null }) {
  const [ruta, setRuta] = useState("");
  const [estado, setEstado] = useState<"" | "subiendo" | "listo" | "error">("");
  const [detalle, setDetalle] = useState("");

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setRuta("");
    if (!f) return setEstado("");
    const ext = TIPOS_ARCHIVO[f.type];
    if (!ext || f.size > 8 * 1024 * 1024) {
      setDetalle(ext ? "El archivo pesa más de 8 MB." : "Usa un PDF o una imagen JPG o PNG.");
      return setEstado("error");
    }
    setEstado("subiendo");
    try {
      const destino = `${condominioId}/${carpeta}/${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient().storage.from("evidencias").upload(destino, f, { contentType: f.type });
      if (error) throw error;
      setRuta(destino);
      setEstado("listo");
    } catch (err) {
      console.error("Error al subir el documento", err);
      setDetalle("Intenta de nuevo.");
      setEstado("error");
    }
  }

  return (
    <div>
      <label className="block text-sm font-semibold">
        {etiqueta}
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={elegir} className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg p-2 text-sm font-normal" />
      </label>
      <input type="hidden" name={name} value={ruta} />
      <BloqueoEnvio mensaje={estado === "subiendo" ? "Espera a que termine de subir el documento." : ""} />
      <p className="mt-1 text-xs text-mute">
        {actual ? (
          <>
            Ya hay uno guardado:{" "}
            <a href={actual} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              ver documento
            </a>
            . Elige otro archivo solo para reemplazarlo.
          </>
        ) : (
          "PDF o imagen, hasta 8 MB."
        )}
      </p>
      {estado === "subiendo" && <p role="status" className="text-sm text-mute">Subiendo…</p>}
      {estado === "listo" && <p role="status" className="text-sm font-semibold">Documento listo. Guarda para conservarlo.</p>}
      {estado === "error" && <p role="alert" className="text-sm font-semibold text-red">No se pudo subir el documento. {detalle}</p>}
    </div>
  );
}

/** Firma con el dedo o el mouse. Se guarda como PNG y deja la ruta en un input oculto `name`. */
export function FirmaInput({ name, condominioId }: { name: string; condominioId: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [ruta, setRuta] = useState("");
  const [estado, setEstado] = useState<"" | "subiendo" | "listo" | "error">("");
  const [trazada, setTrazada] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(0); // cambia con cada trazo o borrado: descarta un guardado que ya quedó viejo

  useEffect(() => () => clearTimeout(espera.current), []);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = lienzo.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  }

  function inicio(e: React.PointerEvent<HTMLCanvasElement>) {
    clearTimeout(espera.current);
    version.current++;
    dibujando.current = true;
    lienzo.current!.setPointerCapture(e.pointerId);
    const ctx = lienzo.current!.getContext("2d")!;
    const p = punto(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    setRuta("");
    setEstado("");
    setTrazada(true);
  }

  function trazo(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const ctx = lienzo.current!.getContext("2d")!;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#132c4b";
    const p = punto(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  /** Al levantar el dedo se espera un momento (por si sigue otro trazo) y la firma se guarda sola. */
  function fin() {
    if (!dibujando.current) return;
    dibujando.current = false;
    clearTimeout(espera.current);
    espera.current = setTimeout(guardar, 900);
  }

  function limpiar() {
    clearTimeout(espera.current);
    version.current++;
    dibujando.current = false;
    const c = lienzo.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setRuta("");
    setEstado("");
    setTrazada(false);
  }

  async function guardar() {
    clearTimeout(espera.current);
    const c = lienzo.current;
    if (!c) return;
    const v = version.current;
    setEstado("subiendo");
    try {
      const blob = await new Promise<Blob>((ok, fallo) => c.toBlob((b) => (b ? ok(b) : fallo(new Error())), "image/png"));
      const guardada = await subir(blob, condominioId, "firmas", "png");
      if (v !== version.current) return; // se siguió firmando o se borró mientras subía
      setRuta(guardada);
      setEstado("listo");
    } catch {
      if (v === version.current) setEstado("error");
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Firma digital</p>
      <canvas
        ref={lienzo}
        width={600}
        height={220}
        onPointerDown={inicio}
        onPointerMove={trazo}
        onPointerUp={fin}
        onPointerCancel={fin}
        aria-label="Área para firmar"
        className="w-full touch-none border-2 border-navy bg-white"
      />
      <div className="flex gap-2">
        <button type="button" onClick={limpiar} className="min-h-11 touch-manipulation border-2 border-navy bg-surface px-4 text-sm font-extrabold">
          Borrar firma
        </button>
        {estado === "error" && (
          <button type="button" onClick={guardar} className="min-h-11 touch-manipulation border-2 border-navy bg-surface px-4 text-sm font-extrabold">
            Reintentar
          </button>
        )}
      </div>
      <input type="hidden" name={name} value={ruta} />
      <BloqueoEnvio
        mensaje={estado === "error" ? "No se pudo guardar la firma. Toca «Reintentar», o «Borrar firma» si no vas a firmar." : trazada && estado !== "listo" ? "Espera a que se guarde la firma." : ""}
      />
      {trazada && estado === "" && <p className="text-sm text-mute">La firma se guarda sola al terminar.</p>}
      {estado === "subiendo" && <p role="status" className="text-sm text-mute">Guardando la firma…</p>}
      {estado === "listo" && <p role="status" className="text-sm font-semibold">✓ Firma guardada.</p>}
      {estado === "error" && <p role="alert" className="text-sm font-semibold text-red">No se pudo guardar la firma. Toca «Reintentar».</p>}
    </div>
  );
}
