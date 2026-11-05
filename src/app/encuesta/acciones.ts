"use server";

import { redirect } from "next/navigation";
import { adminClient } from "@/lib/supabase/admin";
import { hoyISO } from "@/lib/fechas";
import { idsDeComplemento, leerRespuestas, tieneTodas, type Estructura, type Respuestas } from "@/lib/cuestionarios";

/** Respuesta por el enlace público o el QR: sin sesión. Máximo 2 por casa; la casa debe existir en el condominio. */
export async function responderPublico(token: string, formData: FormData) {
  const volver = (m: string): never => redirect(`/encuesta/${token}?error=${encodeURIComponent(m)}`);
  // Campo oculto que solo llenan los robots: se finge éxito sin guardar nada.
  if (String(formData.get("sitio_web") ?? "")) redirect(`/encuesta/${token}?gracias=1`);
  const db = adminClient();
  const { data: c } = await db.from("cuestionarios").select("id, condominio_id, estructura, abierto, enlace_activo, cierra_en, max_por_unidad, complementa_a").eq("token", token).maybeSingle();
  if (!c || !c.abierto || !c.enlace_activo || (c.cierra_en && c.cierra_en < hoyISO())) return volver("Esta encuesta ya está cerrada.");
  const leido = leerRespuestas(c.estructura as Estructura, formData);
  if ("error" in leido) return volver(leido.error);

  const casa = String(formData.get("p1") ?? "").trim();
  const { data: unidad } = await db.from("unidades").select("numero").eq("condominio_id", c.condominio_id).eq("activa", true).eq("numero", casa).maybeSingle();
  if (!unidad) return volver(`La casa ${casa} no existe en este condominio. Revisa el número.`);
  if (c.complementa_a) {
    const ids = idsDeComplemento(c.estructura as Estructura);
    const { data: previas } = await db.from("cuestionario_respuestas").select("respuestas").eq("cuestionario_id", c.complementa_a).eq("unidad", casa);
    if ((previas ?? []).some((p) => tieneTodas(p.respuestas as Respuestas, ids))) return volver(`La casa ${casa} ya respondió estas preguntas en la encuesta principal. ¡Gracias!`);
  }
  const { count } = await db.from("cuestionario_respuestas").select("id", { count: "exact", head: true }).eq("cuestionario_id", c.id).eq("unidad", casa);
  if ((count ?? 0) >= c.max_por_unidad) return volver(`La casa ${casa} ya alcanzó el máximo de ${c.max_por_unidad} respuestas. ¡Gracias!`);

  const { error } = await db.from("cuestionario_respuestas").insert({
    cuestionario_id: c.id,
    condominio_id: c.condominio_id,
    unidad: casa,
    respuestas: leido.respuestas,
    origen: "web",
  });
  if (error?.message.includes("limite_unidad")) return volver(`La casa ${casa} ya alcanzó el máximo de ${c.max_por_unidad} respuestas. ¡Gracias!`);
  if (error) return volver("No se pudo guardar tu respuesta. Intenta de nuevo.");
  redirect(`/encuesta/${token}?gracias=1`);
}
