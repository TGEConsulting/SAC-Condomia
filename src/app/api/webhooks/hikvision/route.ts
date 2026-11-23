import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Detalle del evento de control de acceso que envía el dispositivo. */
interface EventoAcceso {
  cardNo?: string;
  employeeNoString?: string;
  doorNo?: number;
  majorEventType?: number;
  subEventType?: number;
  name?: string;
}

/** Sobre del evento (puede venir con o sin la envoltura). */
interface SobreEvento {
  eventType?: string;
  dateTime?: string;
  AccessControllerEvent?: EventoAcceso;
}

const hash = (s: string) => createHash("sha256").update(s).digest();

function tokenValido(recibido: string | null): boolean {
  const esperado = process.env.HIKVISION_WEBHOOK_SECRET;
  if (!esperado || !recibido) return false;
  return timingSafeEqual(hash(recibido), hash(esperado));
}

function parsear(texto: string): SobreEvento | null {
  try {
    return JSON.parse(texto) as SobreEvento;
  } catch {
    return null;
  }
}

/** Extrae el evento desde multipart/form-data o application/json. */
async function leerEvento(req: Request): Promise<SobreEvento | null> {
  const tipo = req.headers.get("content-type") ?? "";
  if (tipo.includes("multipart/form-data")) {
    const form = await req.formData();
    for (const campo of ["event_log", "AccessControllerEvent"]) {
      const valor = form.get(campo);
      if (typeof valor === "string") {
        const dato = parsear(valor);
        if (!dato) return null;
        // «AccessControllerEvent» suelto trae solo el detalle: se envuelve.
        return campo === "AccessControllerEvent" && !dato.AccessControllerEvent ? { eventType: "AccessControllerEvent", AccessControllerEvent: dato as EventoAcceso } : dato;
      }
    }
    return null;
  }
  return parsear(await req.text());
}

export async function POST(req: Request) {
  if (!tokenValido(new URL(req.url).searchParams.get("token"))) {
    return NextResponse.json({ ok: false, error: "Token inválido." }, { status: 401 });
  }
  const sobre = await leerEvento(req);
  if (!sobre) return NextResponse.json({ ok: false, error: "Evento ilegible." }, { status: 400 });

  const ev = sobre.AccessControllerEvent;
  // Latidos y otros eventos sin detalle de acceso se confirman sin registrar.
  if (!ev || typeof ev.subEventType !== "number") return NextResponse.json({ ok: true, registrado: false });

  const cardNo = ev.cardNo?.trim() || null;
  const employeeNo = ev.employeeNoString?.trim() || null;
  const admin = adminClient();

  // Relaciona el evento con el tag (por tarjeta o por usuario del controlador).
  let tag: { id: string; condominio_id: string } | null = null;
  if (cardNo) {
    const { data } = await admin.from("tags_acceso").select("id, condominio_id").eq("card_no", cardNo).maybeSingle();
    tag = data;
  }
  if (!tag && employeeNo) {
    const { data } = await admin.from("tags_acceso").select("id, condominio_id").eq("employee_no", employeeNo).maybeSingle();
    tag = data;
  }

  const fecha = sobre.dateTime && !Number.isNaN(Date.parse(sobre.dateTime)) ? new Date(sobre.dateTime).toISOString() : new Date().toISOString();
  const { error } = await admin.from("bitacora_accesos").insert({
    condominio_id: tag?.condominio_id ?? null,
    tag_id: tag?.id ?? null,
    card_no: cardNo,
    employee_no: employeeNo,
    puerta: ev.doorNo !== undefined ? String(ev.doorNo) : null,
    permitido: ev.subEventType === 1,
    tipo_evento: `${ev.majorEventType ?? ""}:${ev.subEventType}`,
    fecha_evento: fecha,
    crudo: sobre,
  });
  if (error) return NextResponse.json({ ok: false, error: "No se pudo registrar el evento." }, { status: 500 });
  return NextResponse.json({ ok: true, registrado: true });
}
