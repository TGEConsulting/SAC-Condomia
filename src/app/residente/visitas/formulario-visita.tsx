"use client";

import { useState } from "react";
import { botonPrimario, campo } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { avisarVisita } from "../acciones";

const sumarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/** Aviso de visita. Una visita recurrente pide rango de fechas y horario: el pase sirve todos esos días dentro del horario. */
export function FormularioVisita({ hoy }: { hoy: string }) {
  const [tipo, setTipo] = useState("unica");
  const [desde, setDesde] = useState(hoy);
  const recurrente = tipo === "recurrente";
  return (
    <form action={avisarVisita} className="space-y-3">
      <label className="block text-sm font-semibold">
        Nombre del visitante
        <input name="visitante" required className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Tipo
        <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo}>
          <option value="unica">Visita única</option>
          <option value="recurrente">Recurrente</option>
          <option value="proveedor">Proveedor</option>
        </select>
      </label>
      {recurrente ? (
        <fieldset className="space-y-3">
          <legend className="text-sm text-mute">El pase servirá todos los días del rango, dentro del horario. Máximo 3 meses.</legend>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Desde
              <input name="fecha" type="date" min={hoy} value={desde} onChange={(e) => setDesde(e.target.value || hoy)} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hasta
              <input name="fecha_hasta" type="date" min={desde} max={sumarDias(desde, 92)} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hora de entrada
              <input name="hora_desde" type="time" defaultValue="08:00" required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hora de salida
              <input name="hora_hasta" type="time" defaultValue="18:00" required className={campo} />
            </label>
          </div>
        </fieldset>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">
            Fecha
            <input name="fecha" type="date" min={hoy} defaultValue={hoy} required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Horario
            <input name="horario" placeholder="18:00–22:00" className={campo} />
          </label>
        </div>
      )}
      <label className="block text-sm font-semibold">
        Vehículo (opcional)
        <input name="vehiculo" placeholder="Placas y modelo" className={campo} />
      </label>
      <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Generando…">Generar pase</BotonEnvio>
    </form>
  );
}
