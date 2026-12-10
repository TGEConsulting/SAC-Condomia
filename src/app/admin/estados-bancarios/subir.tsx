"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { subirEstadoBancario } from "../estados-bancarios-acciones";
import { botonPrimario, campo } from "../ui";

/** Sube uno o varios PDF (uno por llamada, por el límite de tamaño); el mes se toma del nombre del archivo. */
export function SubirEstados() {
  const router = useRouter();
  const archivos = useRef<HTMLInputElement>(null);
  const mes = useRef<HTMLInputElement>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [resultados, setResultados] = useState<{ ok: boolean; mensaje: string }[]>([]);

  async function subir() {
    const lista = Array.from(archivos.current?.files ?? []);
    if (!lista.length) {
      setResultados([{ ok: false, mensaje: "Elige al menos un archivo PDF." }]);
      return;
    }
    setTrabajando(true);
    setResultados([]);
    for (const f of lista) {
      const fd = new FormData();
      fd.set("archivo", f);
      if (mes.current?.value) fd.set("periodo", mes.current.value);
      let r: { ok: boolean; mensaje: string };
      try {
        r = await subirEstadoBancario(fd);
      } catch {
        r = { ok: false, mensaje: `${f.name}: no se pudo subir.` };
      }
      setResultados((prev) => [...prev, r]);
    }
    if (archivos.current) archivos.current.value = "";
    setTrabajando(false);
    router.refresh();
  }

  return (
    <div className="mb-6 max-w-3xl border-2 border-navy bg-surface p-4">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_auto] md:items-end">
        <label className="block text-sm font-semibold">
          Estados de cuenta (PDF, máx. 4 MB cada uno; puedes elegir varios)
          <input ref={archivos} type="file" accept="application/pdf" multiple className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Mes (si el nombre no lo indica)
          <input ref={mes} type="month" className={campo} />
        </label>
        <button type="button" onClick={subir} disabled={trabajando} className={botonPrimario}>
          {trabajando ? "Subiendo…" : "Subir"}
        </button>
      </div>
      <p className="mt-2 text-xs text-mute">El mes se detecta del nombre, por ejemplo «08 2026 Estado de cuenta.pdf».</p>
      {resultados.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm" role="status">
          {resultados.map((r, i) => (
            <li key={i} className={r.ok ? "text-green-dark" : "font-semibold text-red"}>
              {r.ok ? "✓" : "✗"} {r.mensaje}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
