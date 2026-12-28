/** Catálogo de servicios del calendario: cada uno con su color propio (el icono se asigna en el componente). */
export const SERVICIOS = [
  { clave: "limpieza", etiqueta: "Limpieza", color: "#0ea5e9" },
  { clave: "jardineria", etiqueta: "Jardinería", color: "#22c55e" },
  { clave: "alberca", etiqueta: "Alberca", color: "#06b6d4" },
  { clave: "fumigacion", etiqueta: "Fumigación", color: "#ef4444" },
  { clave: "basura", etiqueta: "Recolección de basura", color: "#f97316" },
  { clave: "mantenimiento", etiqueta: "Mantenimiento", color: "#eab308" },
  { clave: "electrico", etiqueta: "Eléctrico", color: "#a855f7" },
  { clave: "agua", etiqueta: "Agua y cisterna", color: "#3b82f6" },
  { clave: "elevador", etiqueta: "Elevador", color: "#14b8a6" },
  { clave: "pintura", etiqueta: "Pintura", color: "#ec4899" },
  { clave: "seguridad", etiqueta: "Seguridad", color: "#6366f1" },
  { clave: "asamblea", etiqueta: "Asamblea", color: "#7c3aed" },
  { clave: "junta", etiqueta: "Junta de comité", color: "#0d9488" },
  { clave: "reparacion", etiqueta: "Reparación", color: "#dc2626" },
  { clave: "inspeccion", etiqueta: "Inspección", color: "#0284c7" },
  { clave: "evento", etiqueta: "Evento social", color: "#db2777" },
  { clave: "otro", etiqueta: "Otro", color: "#64748b" },
] as const;

export type ClaveServicio = (typeof SERVICIOS)[number]["clave"];
export const CLAVES_SERVICIO: string[] = SERVICIOS.map((s) => s.clave);
export const ESTADOS_SERVICIO = ["programado", "realizado", "cancelado"] as const;

export interface EventoServicio {
  id: string;
  servicio: string;
  titulo: string;
  descripcion: string | null;
  fecha: string; // AAAA-MM-DD
  hora_inicio: string | null; // HH:MM[:SS]
  hora_fin: string | null;
  lugar: string | null;
  proveedor: string | null;
  estado: "programado" | "realizado" | "cancelado";
  avisar_residentes: boolean;
  /** Medios del aviso a residentes; si faltan (áreas reservadas) no aplican. */
  aviso_app?: boolean;
  aviso_correo?: boolean;
  aviso_mensaje?: string | null;
  serie_id: string | null;
}

/** Área reservada: aparece en el calendario pero no se programa a mano, por eso no está en SERVICIOS. */
export const RESERVACION = { clave: "reservacion", etiqueta: "Área reservada", color: "#b45309" } as const;

export const infoServicio = (clave: string) => (clave === RESERVACION.clave ? RESERVACION : (SERVICIOS.find((s) => s.clave === clave) ?? SERVICIOS[SERVICIOS.length - 1]));

export interface RespuestaServicio {
  ok: boolean;
  mensaje: string;
}
