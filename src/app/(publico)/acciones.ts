"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function solicitarDemo(formData: FormData) {
  // Campo trampa para bots: un usuario real nunca lo llena.
  if (String(formData.get("sitio") ?? "")) redirect("/plataforma?enviado=1#demo");

  const nombre = String(formData.get("nombre") ?? "").trim();
  const correo = String(formData.get("correo") ?? "").trim();
  const condominio = String(formData.get("condominio") ?? "").trim();
  const unidades = Number(formData.get("unidades"));

  const supabase = await createClient();
  const { error } = await supabase.from("solicitudes_demo").insert({
    nombre,
    correo,
    condominio,
    unidades: Number.isInteger(unidades) && unidades > 0 ? unidades : null,
  });
  redirect(error ? "/plataforma?error=1#demo" : "/plataforma?enviado=1#demo");
}

/** Solicitud de propuesta de administración desde el sitio de la empresa. Se guarda junto con las solicitudes de demostración. */
export async function solicitarPropuesta(formData: FormData) {
  if (String(formData.get("sitio") ?? "")) redirect("/?enviado=1#contacto");

  const nombre = String(formData.get("nombre") ?? "").trim();
  const correo = String(formData.get("correo") ?? "").trim();
  const condominio = String(formData.get("condominio") ?? "").trim();
  const telefono = String(formData.get("telefono") ?? "").trim().slice(0, 30);
  const unidades = Number(formData.get("unidades"));

  const supabase = await createClient();
  const { error } = await supabase.from("solicitudes_demo").insert({
    nombre,
    correo,
    condominio: `${condominio} · Propuesta de administración${telefono ? ` · Tel. ${telefono}` : ""}`,
    unidades: Number.isInteger(unidades) && unidades > 0 ? unidades : null,
  });
  redirect(error ? "/?error=1#contacto" : "/?enviado=1#contacto");
}
