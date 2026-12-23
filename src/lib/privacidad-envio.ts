import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CONTACTO } from "@/app/(publico)/contenido";
import { enviarCorreosEnLote } from "@/lib/envio";
import { plantillaCambioPrivacidad, PUBLICADA_EN, VERSION } from "@/lib/privacidad";

/**
 * Correos de este aviso por día. Resend permite 100 al día entre todas las aplicaciones, y de ahí salen también
 * la confirmación de cuentas nuevas y los cambios de contraseña: el resto queda libre para eso.
 * El día de Resend empieza a medianoche UTC (6:00 p. m. en el centro de México).
 */
export const TOPE_DIARIO = 50;

const CORREO_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Cuenta = { id: string; correo: string; condominios: string[]; confirmada: boolean; enviado: boolean; visto: boolean };

/** Una fila por persona con cuenta activa en algún condominio, aunque tenga varios roles o condominios. Las revocadas no entran. */
async function cuentas(db: SupabaseClient): Promise<Cuenta[]> {
  const [insc, registro] = await Promise.all([
    db.from("inscripciones").select("user_id, condominio_id").eq("estado", "activo").limit(5000),
    db.from("privacidad_avisos").select("user_id, visto_en, correo_enviado_en").eq("version", VERSION).limit(5000),
  ]);
  if (insc.error || registro.error) throw new Error("No se pudieron leer las cuentas.");
  const condominios = new Map<string, Set<string>>();
  for (const i of insc.data) condominios.set(i.user_id, (condominios.get(i.user_id) ?? new Set<string>()).add(i.condominio_id));
  const previos = new Map(registro.data.map((r) => [r.user_id as string, r]));

  const lista: Cuenta[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("No se pudieron leer las cuentas.");
    for (const u of data.users) {
      const suyos = condominios.get(u.id);
      if (!suyos || Date.parse(u.created_at) >= Date.parse(PUBLICADA_EN)) continue;
      const correo = (u.email ?? "").trim().toLowerCase();
      lista.push({
        id: u.id,
        correo,
        condominios: [...suyos],
        confirmada: !!u.email_confirmed_at && CORREO_OK.test(correo),
        enviado: !!previos.get(u.id)?.correo_enviado_en,
        visto: !!previos.get(u.id)?.visto_en,
      });
    }
    if (data.users.length < 1000) return lista;
  }
}

/** Correos de este aviso que ya salieron en el día de Resend (UTC). */
async function enviadosHoy(db: SupabaseClient): Promise<number> {
  const hoy = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
  const { count, error } = await db.from("privacidad_avisos").select("user_id", { count: "exact", head: true }).gte("correo_enviado_en", hoy);
  if (error) throw new Error("No se pudo leer cuántos correos salieron hoy.");
  return count ?? 0;
}

export async function resumenPrivacidad(db: SupabaseClient) {
  const [lista, hoy, { data: condos }] = await Promise.all([cuentas(db), enviadosHoy(db), db.from("condominios").select("id, nombre").order("creado_en")]);
  const contar = (l: Cuenta[]) => ({
    cuentas: l.length,
    conCorreo: l.filter((c) => c.confirmada).length,
    sinConfirmar: l.filter((c) => !c.confirmada).length,
    enviados: l.filter((c) => c.enviado).length,
    vistos: l.filter((c) => c.visto).length,
  });
  const total = contar(lista);
  const pendientes = lista.filter((c) => c.confirmada && !c.enviado).length;
  return {
    total,
    pendientes,
    disponiblesHoy: Math.min(pendientes, Math.max(0, TOPE_DIARIO - hoy)),
    condominios: (condos ?? []).map((k) => ({ id: k.id as string, nombre: k.nombre as string, ...contar(lista.filter((c) => c.condominios.includes(k.id))) })),
  };
}

/** Manda el correo a quienes faltan, hasta el tope del día. Cada persona recibe uno solo, dirigido solo a ella. */
export async function enviarCambioPrivacidad(db: SupabaseClient): Promise<{ enviados: number; fallidos: number; sinRespuesta: number; faltan: number }> {
  const pendientes = (await cuentas(db)).filter((c) => c.confirmada && !c.enviado);
  const lote = pendientes.slice(0, Math.max(0, TOPE_DIARIO - (await enviadosHoy(db))));
  if (!lote.length) return { enviados: 0, fallidos: 0, sinRespuesta: 0, faltan: pendientes.length };
  const ids = lote.map((c) => c.id);

  // Se apartan antes de enviar: si el botón se toca dos veces a la vez, cada persona queda en un solo envío.
  const alta = await db.from("privacidad_avisos").upsert(ids.map((user_id) => ({ user_id, version: VERSION })), { onConflict: "user_id,version", ignoreDuplicates: true });
  if (alta.error) throw new Error("No se pudo preparar el envío. No salió ningún correo.");
  const { data: apartados, error } = await db
    .from("privacidad_avisos")
    .update({ correo_enviado_en: new Date().toISOString() })
    .eq("version", VERSION)
    .in("user_id", ids)
    .is("correo_enviado_en", null)
    .select("user_id");
  if (error) throw new Error("No se pudo preparar el envío. No salió ningún correo.");
  const mios = new Set(apartados.map((a) => a.user_id as string));
  const destinos = lote.filter((c) => mios.has(c.id));
  if (!destinos.length) return { enviados: 0, fallidos: 0, sinRespuesta: 0, faltan: pendientes.length };

  const { data: perfiles } = await db.from("perfiles").select("id, nombre").in("id", [...mios]);
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, String(p.nombre ?? "")]));
  const r = await enviarCorreosEnLote(
    destinos.map((c) => {
      const m = plantillaCambioPrivacidad({ nombre: nombres.get(c.id) ?? "" });
      return { para: c.correo, asunto: m.asunto, html: m.html };
    }),
    [CONTACTO.correo],
  );
  // El tope cabe en un solo lote de Resend: sale completo o no sale. Si lo rechazó, se liberan para reintentar;
  // si no contestó, quedan marcados, porque pudo haber salido y repetirlo mandaría dos correos.
  if (r.enviados === 0 && r.sinRespuesta === 0) {
    await db.from("privacidad_avisos").update({ correo_enviado_en: null }).eq("version", VERSION).in("user_id", [...mios]);
  }
  return { enviados: r.enviados, fallidos: r.fallidos - r.sinRespuesta, sinRespuesta: r.sinRespuesta, faltan: pendientes.length - r.enviados - r.sinRespuesta };
}
