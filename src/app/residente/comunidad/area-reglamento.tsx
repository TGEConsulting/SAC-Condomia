"use client";

import { useState } from "react";

export type AreaReservable = { nombre: string; etiqueta: string; reglamento: { titulo: string; url: string | null; descarga: string | null } | null };

/** Selector de área; si el área elegida tiene reglamento, lo muestra y pide la firma de enterado para poder apartar. */
export function AreaConReglamento({ areas, claseCampo }: { areas: AreaReservable[]; claseCampo: string }) {
  const [elegida, setElegida] = useState(areas[0]?.nombre ?? "");
  const reglamento = areas.find((a) => a.nombre === elegida)?.reglamento ?? null;
  return (
    <>
      <label className="block text-sm font-semibold">
        Área
        <select name="area" value={elegida} onChange={(e) => setElegida(e.target.value)} className={claseCampo}>
          {areas.map((a) => (
            <option key={a.nombre} value={a.nombre}>{a.etiqueta}</option>
          ))}
        </select>
      </label>
      {reglamento && (
        <div className="space-y-3 rounded-lg border border-mute bg-track p-3">
          <p className="text-sm font-extrabold [overflow-wrap:anywhere]">{reglamento.titulo}</p>
          <p className="text-sm">Antes de apartar esta área debes leer su reglamento y firmar de enterado.</p>
          {reglamento.url ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <a href={reglamento.url} target="_blank" rel="noreferrer" className="flex min-h-11 touch-manipulation items-center justify-center rounded-lg border-2 border-navy bg-surface px-3 text-sm font-extrabold">
                Leer el reglamento
              </a>
              {reglamento.descarga && (
                <a href={reglamento.descarga} className="flex min-h-11 touch-manipulation items-center justify-center rounded-lg border-2 border-navy bg-surface px-3 text-sm font-extrabold">
                  Descargar
                </a>
              )}
            </div>
          ) : (
            <p className="text-sm font-semibold text-red">El reglamento no está disponible por ahora. Pídelo a tu administración antes de firmar.</p>
          )}
          <label className="flex min-h-11 touch-manipulation items-start gap-3 text-sm font-semibold">
            <input name="enterado" type="checkbox" required className="mt-0.5 size-5 shrink-0" />
            <span>Leí el reglamento, me comprometo a cumplirlo y firmo de enterado.</span>
          </label>
          <label className="block text-sm font-semibold">
            Tu nombre completo, como firma <span aria-hidden>*</span>
            <input name="firma" required minLength={5} maxLength={120} autoComplete="name" placeholder="Nombre y apellidos" className={claseCampo} />
          </label>
        </div>
      )}
    </>
  );
}
