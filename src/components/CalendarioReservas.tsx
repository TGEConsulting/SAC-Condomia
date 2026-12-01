"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { FechaReservada } from "@/lib/reservas";

const DIAS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
const aISO = (d: Date) => d.toISOString().slice(0, 10);

/** Cuadrícula mensual que marca únicamente las fechas reservadas (sin quién reservó). */
export function CalendarioReservas({ reservas, hoy }: { reservas: FechaReservada[]; hoy: string }) {
  const [a0, m0] = hoy.split("-").map(Number);
  const [mes, setMes] = useState({ a: a0, m: m0 });
  const [sel, setSel] = useState<string | null>(null);

  const porDia = new Map<string, FechaReservada[]>();
  for (const r of reservas) porDia.set(r.fecha, [...(porDia.get(r.fecha) ?? []), r]);

  const primero = new Date(Date.UTC(mes.a, mes.m - 1, 1));
  const desfase = (primero.getUTCDay() + 6) % 7;
  const diasMes = new Date(Date.UTC(mes.a, mes.m, 0)).getUTCDate();
  const celdas = Array.from({ length: Math.ceil((desfase + diasMes) / 7) * 7 }, (_, i) => {
    const d = new Date(Date.UTC(mes.a, mes.m - 1, 1 - desfase + i));
    return { iso: aISO(d), dia: d.getUTCDate(), delMes: d.getUTCMonth() === mes.m - 1 };
  });
  const nombreMes = primero.toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" }).replace(" de ", " ");
  const irMes = (delta: number) => {
    const d = new Date(Date.UTC(mes.a, mes.m - 1 + delta, 1));
    setMes({ a: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
    setSel(null);
  };
  const fechaLarga = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const color = (lista: FechaReservada[]) => (lista.some((r) => r.estado === "aprobada") ? "bg-[#b45309] text-white" : "bg-[#fde68a] text-[#132c4b]");

  return (
    <section aria-label="Calendario de fechas reservadas" data-no-swipe className="space-y-2 border-2 border-navy bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => irMes(-1)} aria-label="Mes anterior" className="grid size-11 place-items-center rounded-full border-2 border-navy">
          <ChevronLeft size={18} />
        </button>
        <h3 aria-live="polite" className="font-extrabold first-letter:uppercase">{nombreMes}</h3>
        <button type="button" onClick={() => irMes(1)} aria-label="Mes siguiente" className="grid size-11 place-items-center rounded-full border-2 border-navy">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border-2 border-navy">
        <div className="grid grid-cols-7 border-b-2 border-navy bg-track text-center text-[11px] font-extrabold text-mute">
          {DIAS.map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map((c) => {
            // Solo se marcan las fechas del mes en pantalla.
            const lista = c.delMes ? porDia.get(c.iso) : undefined;
            const clase = `min-h-11 min-w-0 border-b border-r border-line p-1 text-left sm:min-h-16 ${c.delMes ? "" : "opacity-35"}`;
            const numero = <span className={`text-xs font-extrabold ${c.iso === hoy ? "underline underline-offset-2" : ""}`}>{c.dia}</span>;
            if (!lista)
              return (
                <div key={c.iso} className={clase}>{numero}</div>
              );
            return (
              <button
                key={c.iso}
                type="button"
                onClick={() => setSel(c.iso)}
                aria-pressed={sel === c.iso}
                aria-label={`${fechaLarga(c.iso)}: ${lista.map((r) => `${r.area} ${r.estado === "aprobada" ? "reservado" : "por aprobar"}`).join(", ")}`}
                className={`${clase} ${color(lista)} ${sel === c.iso ? "outline-3 -outline-offset-3 outline-navy" : ""}`}
              >
                {numero}
                <span className="hidden sm:block">
                  {lista.map((r, i) => (
                    <span key={i} className="block truncate text-[11px] font-semibold">{r.area}</span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute" aria-label="Leyenda">
        <li className="flex items-center gap-1"><span aria-hidden className="size-3 rounded-sm bg-[#b45309]" /> Reservado</li>
        <li className="flex items-center gap-1"><span aria-hidden className="size-3 rounded-sm bg-[#fde68a]" /> Apartado (por aprobar)</li>
      </ul>

      {sel && porDia.get(sel) && (
        <div aria-live="polite" className="rounded-lg border-2 border-navy bg-bg p-2 text-sm">
          <p className="font-extrabold first-letter:uppercase">{fechaLarga(sel)}</p>
          <ul>
            {porDia.get(sel)!.map((r, i) => (
              <li key={i}>
                {r.area}
                {r.horario ? ` · ${r.horario}` : ""} — {r.estado === "aprobada" ? "reservado" : "por aprobar"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
