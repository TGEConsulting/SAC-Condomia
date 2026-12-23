"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { CONTACTO } from "@/app/(publico)/contenido";
import { correoConfigurado, enviarCorreo } from "@/lib/envio";
import { plantillaCambioPrivacidad } from "@/lib/privacidad";
import { enviarCambioPrivacidad } from "@/lib/privacidad-envio";

const RUTA = "/maestro/privacidad";

function volver(tipo: "ok" | "error", mensaje: string): never {
  redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
}

async function exigirSuperadmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("perfiles").select("es_superadmin, nombre").eq("id", user.id).single();
  if (!data?.es_superadmin) redirect("/panel");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !correoConfigurado()) volver("error", "El correo no está configurado en el servidor.");
  return { user, nombre: String(data.nombre ?? "") };
}

/** Manda el correo solo a quien está viendo el Panel maestro. No cuenta como enviado. */
export async function enviarPruebaPrivacidad() {
  const { user, nombre } = await exigirSuperadmin();
  if (!user.email) volver("error", "Tu cuenta no tiene correo.");
  const m = plantillaCambioPrivacidad({ nombre });
  const r = await enviarCorreo([user.email], `[Prueba] ${m.asunto}`, m.html, undefined, [CONTACTO.correo]);
  if (!r.ok) volver("error", `No se pudo enviar la prueba. ${r.detalle ?? ""}`.trim());
  volver("ok", "Prueba enviada solo a tu correo.");
}

/** Manda el correo a las cuentas que faltan, hasta el tope del día. No se puede deshacer. */
export async function enviarAvisoPrivacidad() {
  await exigirSuperadmin();
  let r: Awaited<ReturnType<typeof enviarCambioPrivacidad>>;
  try {
    r = await enviarCambioPrivacidad(adminClient());
  } catch (e) {
    volver("error", e instanceof Error ? e.message : "No se pudo enviar.");
  }
  revalidatePath(RUTA);
  if (r.sinRespuesta) volver("error", `El servicio de correo no contestó y ${r.sinRespuesta} correos quizá salieron. Revísalo en Resend antes de repetir: quedaron marcados para no mandarlos dos veces.`);
  if (r.fallidos) volver("error", "El servicio de correo rechazó el envío y no salió ninguno. Puedes intentarlo de nuevo más tarde.");
  if (!r.enviados) volver("error", r.faltan ? "Ya salieron los correos de hoy. El resto se puede enviar después de las 6:00 p. m." : "No falta nadie por avisar.");
  volver("ok", `Correos enviados: ${r.enviados}.${r.faltan ? ` Faltan ${r.faltan}: envíalos después de las 6:00 p. m.` : ""}`);
}
