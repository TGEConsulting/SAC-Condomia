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

export type DatosFiscales = {
  razon_social: string | null;
  rfc: string | null;
  banco: string | null;
  titular: string | null;
  clabe: string | null;
  cuenta: string | null;
};

/** Dígito verificador de la CLABE (pesos 3-7-1 sobre los primeros 17 dígitos). */
export function clabeValida(clabe: string) {
  if (!/^\d{18}$/.test(clabe)) return false;
  const suma = [...clabe.slice(0, 17)].reduce((t, d, i) => t + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0);
  return (10 - (suma % 10)) % 10 === Number(clabe[17]);
}

/** Lee los datos fiscales y bancarios del proveedor (solo los captura la administración). */
export function leerFiscales(f: FormData): DatosFiscales | { error: string } {
  const rfc = texto(f, "rfc", 13).toUpperCase().replace(/[\s-]/g, "");
  if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) return { error: "El RFC no tiene el formato correcto (12 o 13 caracteres)." };
  const clabe = texto(f, "clabe", 30).replace(/\D/g, "");
  if (clabe && !clabeValida(clabe)) return { error: "La CLABE debe tener 18 dígitos válidos. Revísala con el proveedor." };
  return {
    razon_social: texto(f, "razon_social", 160) || null,
    rfc: rfc || null,
    banco: texto(f, "banco", 80) || null,
    titular: texto(f, "titular", 160) || null,
    clabe: clabe || null,
    cuenta: texto(f, "cuenta", 30) || null,
  };
}

/** Lo que falta para poder facturarle y pagarle al proveedor. */
export function faltantesFiscales(d: (Partial<DatosFiscales> & { constancia_fiscal?: string | null; caratula_bancaria?: string | null }) | null | undefined) {
  const faltan: string[] = [];
  if (!d?.rfc) faltan.push("RFC");
  if (!d?.constancia_fiscal) faltan.push("constancia de situación fiscal");
  if (!d?.banco || !d?.clabe) faltan.push("banco y CLABE");
  return faltan;
}
