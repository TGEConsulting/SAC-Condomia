"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo, plantillaInvitacion } from "@/lib/envio";
import { pendientesDeInvitar } from "@/lib/invitar";

const RUTA = "/admin/unidades/directorio";
const LOTE = 25;
const DIAS = 30;

const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Envía un lote de invitaciones por correo (un correo por dirección, con un enlace por unidad). */
export async function invitarDirectorio(formData: FormData) {
  const { supabase, user, condominioId, condominio } = await contextoAdmin();
  if (formData.get("confirmo") !== "on") aviso("error", "Marca la casilla para confirmar el envío.");
  if (!correoConfigurado()) aviso("error", "El envío de correo no está configurado en el servidor.");

  const grupos = await pendientesDeInvitar(supabase, condominioId, user.email);
  let enviados = 0;
  let fallidos = 0;
  for (const [correo, g] of [...grupos.entries()].slice(0, LOTE)) {
    const unidades: { unidad: string; codigo: string; contacto: string; inv: string }[] = [];
    for (const f of g.filas) {
      const { data: inv } = await supabase
        .from("invitaciones")
        .insert({ condominio_id: condominioId, rol: "residente", unidad: f.unidad, expira_en: new Date(Date.now() + DIAS * 86400000).toISOString() })
        .select("id, codigo")
        .single();
      if (inv) unidades.push({ unidad: f.unidad, codigo: inv.codigo, contacto: f.id, inv: inv.id });
    }
    if (!unidades.length) {
      fallidos++;
      continue;
    }
    const { asunto, html } = plantillaInvitacion({ condominio: condominio.nombre, nombre: g.nombre, unidades, dias: DIAS });
    const r = await enviarCorreo([correo], asunto, html);
    if (r.ok) {
      enviados++;
      for (const u of unidades) await supabase.from("contactos_unidad").update({ invitado_en: new Date().toISOString(), invitacion_id: u.inv, codigo_invitacion: u.codigo }).eq("id", u.contacto);
    } else {
      fallidos++;
      // la invitación no salió: se elimina para no dejar códigos sueltos
      for (const u of unidades) await supabase.from("invitaciones").delete().eq("id", u.inv);
    }
    await new Promise((res) => setTimeout(res, 600)); // el servicio de correo limita los envíos por segundo
  }
  revalidatePath(RUTA);
  const quedan = Math.max(0, grupos.size - enviados - fallidos);
  aviso(fallidos ? "error" : "ok", `Se enviaron ${enviados} invitaciones${fallidos ? `; ${fallidos} fallaron` : ""}. Quedan ${quedan} por enviar.`);
}
