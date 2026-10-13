export const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export type DatosProveedor = {
  nombre: string;
  empresa: string | null;
  servicio: string | null;
  telefono: string | null;
  identificacion: string | null;
  unidades: string[];
  dias: number[];
  hora_desde: string;
  hora_hasta: string;
  notas: string | null;
};

const texto = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const hora = (s: string, defecto: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : defecto);

/** Lee y limpia el formulario de un proveedor autorizado (administrador y vigilante usan el mismo). */
export function leerProveedor(f: FormData): DatosProveedor | { error: string } {
  const nombre = texto(f, "nombre");
  if (nombre.length < 3) return { error: "Escribe el nombre del proveedor." };
  const dias = DIAS.map((_, i) => i).filter((i) => f.get(`dia_${i}`) === "on");
  if (!dias.length) return { error: "Elige al menos un día de la semana." };
  const desde = hora(texto(f, "hora_desde", 5), "07:00");
  const hasta = hora(texto(f, "hora_hasta", 5), "19:00");
  if (desde >= hasta) return { error: "La hora de salida debe ser posterior a la de entrada." };
  const unidades = [...new Set(texto(f, "unidades", 300).split(/[,;\s]+/).map((u) => u.trim()).filter(Boolean))].slice(0, 60);
  return {
    nombre,
    empresa: texto(f, "empresa") || null,
    servicio: texto(f, "servicio") || null,
    telefono: texto(f, "telefono", 30) || null,
    identificacion: texto(f, "identificacion", 60) || null,
    unidades,
    dias,
    hora_desde: desde,
    hora_hasta: hasta,
    notas: texto(f, "notas", 300) || null,
  };
}

/** ¿Hoy y a esta hora puede entrar? Usa la hora de la Ciudad de México. */
export function permitidoAhora(p: { dias: number[]; hora_desde: string; hora_hasta: string }, ahora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(ahora);
  const get = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const hhmm = `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`;
  return p.dias.includes(dia) && hhmm >= p.hora_desde.slice(0, 5) && hhmm <= p.hora_hasta.slice(0, 5);
}

export const resumenHorario = (p: { dias: number[]; hora_desde: string; hora_hasta: string }) => {
  const dias = p.dias.length === 7 ? "Todos los días" : p.dias.length === 5 && !p.dias.includes(0) && !p.dias.includes(6) ? "Lun a Vie" : p.dias.map((d) => DIAS[d]).join(", ");
  return `${dias} · ${p.hora_desde.slice(0, 5)} a ${p.hora_hasta.slice(0, 5)}`;
};
