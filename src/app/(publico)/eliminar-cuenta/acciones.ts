"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { enviarCorreo, escapar } from "@/lib/envio";
import { createClient } from "@/lib/supabase/server";
import { CONTACTO } from "../contenido";
import { BAJA_PEDIDA } from "./pedida";

/**
 * La persona pide que eliminen su cuenta. No borra nada: le llega a TGE, que revisa qué debe conservar el condominio y la elimina
 * (docs/GOOGLE_PLAY.md, «Cuando alguien pide eliminar su cuenta»).
 */
export async function pedirEliminarCuenta(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const galletas = await cookies();
  if (galletas.get(BAJA_PEDIDA)?.value === user.id) redirect("/eliminar-cuenta");
  if (formData.get("seguro") !== "si") redirect("/eliminar-cuenta?error=marca");

  const [{ data: perfil }, { data: inscripciones }] = await Promise.all([
    supabase.from("perfiles").select("nombre").eq("id", user.id).maybeSingle(),
    supabase.from("inscripciones").select("rol, unidad, estado, condominios(nombre)").eq("user_id", user.id),
  ]);
  const nombre = perfil?.nombre?.trim() ?? "";
  const donde = (inscripciones ?? []).map((i) => [(i.condominios as unknown as { nombre: string } | null)?.nombre, i.rol, i.unidad && `unidad ${i.unidad}`, i.estado].filter(Boolean).join(" · "));

  const { ok } = await enviarCorreo(
    [CONTACTO.correo],
    "Piden eliminar una cuenta de SAC Condomia",
    `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
      <h2 style="margin:0 0 12px">Piden eliminar su cuenta</h2>
      <p>Lo pidió desde su propia sesión en Condomia.</p>
      <ul><li>Nombre: ${escapar(nombre || "sin nombre")}</li><li>Correo: ${escapar(user.email)}</li><li>Cuenta: ${escapar(user.id)}</li>${donde.map((d) => `<li>${escapar(d)}</li>`).join("")}</ul>
      <p>Tienes 20 días hábiles para contestar. Si respondes este correo, le llega a esa persona.</p></div>`,
    undefined,
    [user.email],
  );
  if (!ok) redirect("/eliminar-cuenta?error=envio");
  galletas.set(BAJA_PEDIDA, user.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  await enviarCorreo(
    [user.email],
    "Recibimos tu solicitud para eliminar tu cuenta de SAC Condomia",
    `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
      <h2 style="margin:0 0 12px">Recibimos tu solicitud</h2>
      <p>Hola${nombre ? ` ${escapar(nombre)}` : ""},</p>
      <p>Pediste eliminar tu cuenta de SAC Condomia. Te contestaremos en un máximo de 20 días hábiles. Mientras tanto tu cuenta sigue funcionando.</p>
      <p><strong>Si no lo pediste tú o cambiaste de opinión</strong>, responde este correo.</p></div>`,
    undefined,
    [CONTACTO.correo],
  );
  redirect("/eliminar-cuenta");
}
