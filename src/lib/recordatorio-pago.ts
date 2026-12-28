import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarCorreo, plantillaRecordatorioPago } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";

/** Recordatorio de pago a las casas con saldo: lo usan el botón de «Unidades bloqueadas» y el envío programado del fondo de reserva. */
export const NOMBRE = { ord: "Cuota ordinaria", ext: "Cuota extraordinaria", fondo: "Fondo de reserva" } as const;
export type Concepto = keyof typeof NOMBRE;
export const CLAVE: Record<Concepto, string> = { ord: "ordinaria", ext: "extraordinaria", fondo: "fondo" };
export type Objetivo = { unidad: string; saldos: Partial<Record<Concepto, number>>; suspendida: boolean; limite: string | null };

const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
/** Último día para pagar: el anterior al inicio del bloqueo. */
export const limiteAntesDe = (desde: string) => fechaLarga(new Date(Date.parse(`${desde}T12:00:00Z`) - 86400000).toISOString().slice(0, 10));

/** Avisa en la aplicación y por correo a cada casa, y deja registro para no repetir en 7 días. Se detiene al llegar a `hasta` (milisegundos). */
export async function enviarRecordatorios(db: SupabaseClient, condominio: { id: string; nombre: string }, objetivos: Objetivo[], conceptos: Concepto[], hasta = Infinity) {
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const cuenta = { unidades: 0, correos: 0, notificados: 0, fallidos: 0, sinMedio: [] as string[] };
  const responder = await responderA(condominio.id);
  for (const f of objetivos) {
    if (Date.now() > hasta) break;
    const detalle = (Object.keys(f.saldos) as Concepto[]).map((k) => ({ nombre: NOMBRE[k], saldo: f.saldos[k]! }));
    const titulo = f.suspendida ? "Servicios suspendidos por adeudo" : "Recordatorio de pago";
    const cuerpo = `Tu unidad ${f.unidad} tiene saldo pendiente: ${detalle.map((d) => `${d.nombre} ${mxn.format(d.saldo)}`).join("; ")}. ${
      f.suspendida ? "Tus reservaciones, pases y paquetería están suspendidos; regulariza tu pago para reactivarlos." : `Págalo${f.limite ? ` a más tardar el ${f.limite}` : " a la brevedad"} para evitar que se suspendan tus reservaciones, pases y paquetería.`
    }`;

    // En la aplicación: a quienes tienen cuenta en la unidad
    const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominio.id).eq("unidad", f.unidad).eq("rol", "residente").eq("estado", "activo");
    const usuarios = [...new Set((insc ?? []).map((i) => i.user_id as string))];
    if (usuarios.length) {
      await db.from("notificaciones").insert(usuarios.map((u) => ({ user_id: u, condominio_id: condominio.id, titulo, cuerpo, url: "/residente/perfil" })));
      cuenta.notificados += usuarios.length;
    }

    // Por correo: a los contactos de la unidad con correo registrado
    const { data: contactos } = await db.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condominio.id).eq("unidad", f.unidad).not("correo", "is", null);
    const vistos = new Set<string>();
    let enviadosUnidad = 0;
    for (const c of contactos ?? []) {
      const correo = String(c.correo ?? "").trim().toLowerCase();
      if (!correo || vistos.has(correo)) continue;
      vistos.add(correo);
      const { asunto, html } = plantillaRecordatorioPago({ condominio: condominio.nombre, nombre: c.nombre ?? "vecino", unidad: f.unidad, conceptos: detalle, suspendida: f.suspendida, limite: f.limite });
      const r = await enviarCorreo([correo], asunto, html, undefined, responder);
      if (r.ok) enviadosUnidad++;
      else cuenta.fallidos++;
      await new Promise((ok) => setTimeout(ok, 600));
    }
    if (!usuarios.length && !vistos.size) cuenta.sinMedio.push(f.unidad);
    cuenta.correos += enviadosUnidad;
    await db.from("envios_recordatorio_fondo").insert({ condominio_id: condominio.id, unidad: f.unidad, correos: enviadosUnidad, notificados: usuarios.length, conceptos: conceptos.map((c) => CLAVE[c]) });
    cuenta.unidades++;
  }
  return cuenta;
}
