"use client";

import { useEffect, useRef, useState } from "react";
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
  const [horaDe, setHoraDe] = useState("");
  const [horaA, setHoraA] = useState("");
  const campoHoraA = useRef<HTMLInputElement>(null);
  const recurrente = tipo === "recurrente";
  const horasMal = !!horaDe && !!horaA && horaA <= horaDe;

  // La hora de salida se revisa aquí mismo: si va antes que la de entrada, el aviso sale junto al campo y no se pierde lo escrito.
  useEffect(() => {
    campoHoraA.current?.setCustomValidity(horasMal ? "La hora de salida debe ser posterior a la de entrada." : "");
  }, [horasMal, recurrente]);

  // Cada tipo de visita empieza con su propio horario (recurrente: 08:00–18:00; única: sin horario).
  const cambiarTipo = (t: string) => {
    setTipo(t);
    setHoraDe(t === "recurrente" ? "08:00" : "");
    setHoraA(t === "recurrente" ? "18:00" : "");
  };
  return (
    <form action={avisarVisita} className="space-y-3">
      <p className="text-xs text-mute">Los campos con <span aria-hidden>*</span><span className="sr-only">asterisco</span> son obligatorios.</p>
      <label className="block text-sm font-semibold">
        Nombre del visitante <span aria-hidden>*</span>
        <input name="visitante" required maxLength={80} autoComplete="off" autoCapitalize="words" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Tipo
        <select name="tipo" value={tipo} onChange={(e) => cambiarTipo(e.target.value)} className={campo}>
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
              Desde <span aria-hidden>*</span>
              <input name="fecha" type="date" min={hoy} value={desde} onChange={(e) => setDesde(e.target.value || hoy)} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hasta <span aria-hidden>*</span>
              <input name="fecha_hasta" type="date" min={desde} max={sumarDias(desde, 92)} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hora de entrada <span aria-hidden>*</span>
              <input name="hora_desde" type="time" value={horaDe} onChange={(e) => setHoraDe(e.target.value)} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Hora de salida <span aria-hidden>*</span>
              <input ref={campoHoraA} name="hora_hasta" type="time" value={horaA} onChange={(e) => setHoraA(e.target.value)} required aria-describedby="visita-horas" className={campo} />
            </label>
          </div>
          {horasMal && <p id="visita-horas" role="alert" className="text-sm font-semibold text-red">La hora de salida debe ser posterior a la de entrada.</p>}
        </fieldset>
      ) : (
        <fieldset className="space-y-3">
          <label className="block text-sm font-semibold">
            Fecha <span aria-hidden>*</span>
            <input name="fecha" type="date" min={hoy} defaultValue={hoy} required className={campo} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Llega a las (opcional)
              <input name="horario_de" type="time" value={horaDe} onChange={(e) => setHoraDe(e.target.value)} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Se va a las (opcional)
              <input ref={campoHoraA} name="horario_a" type="time" value={horaA} onChange={(e) => setHoraA(e.target.value)} aria-describedby="visita-horas" className={campo} />
            </label>
          </div>
          {horasMal && <p id="visita-horas" role="alert" className="text-sm font-semibold text-red">La hora de salida debe ser posterior a la de entrada.</p>}
        </fieldset>
      )}
      <label className="block text-sm font-semibold">
        Vehículo (opcional)
        <input name="vehiculo" placeholder="Placas y modelo" maxLength={80} autoComplete="off" autoCapitalize="characters" className={campo} />
      </label>
      <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Generando…">Generar pase</BotonEnvio>
    </form>
  );
}
