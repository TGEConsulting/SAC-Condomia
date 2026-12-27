import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreo, escapar, URL_SITIO } from "./envio";
import { responderA } from "./responder-a";

type Pendiente = { convenio_id: string; clave: string; titulo: string; cuerpo: string; correo_intentos: number; convenios_pago: { condominio_id: string; unidad: string; correo: string | null; propietario: string | null; condominios: { nombre: string } } };

/**
 * Envía por correo los avisos de convenios que faltan, a la dirección del propietario en el convenio: así llegan también a las casas sin cuenta.
 * Cada aviso se aparta antes de enviarse; si dos procesos corren a la vez, sale una sola vez. Los de hace más de tres días ya no se envían.
 */
export async function enviarAvisosConvenio(db: SupabaseClient, convenioId?: string) {
  if (!correoConfigurado()) return { enviados: 0, fallidos: 0 };
  let q = db
    .from("convenio_avisos")
    .select("convenio_id, clave, titulo, cuerpo, correo_intentos, convenios_pago!inner(condominio_id, unidad, correo, propietario, condominios(nombre))")
    .is("correo_en", null)
    .lt("correo_intentos", 3)
    .not("convenios_pago.correo", "is", null)
    .gte("creado_en", new Date(Date.now() - 3 * 86400000).toISOString())
    .order("creado_en")
    .limit(40);
  if (convenioId) q = q.eq("convenio_id", convenioId);
  const { data } = await q;
  let enviados = 0;
  let fallidos = 0;
  const respuesta = new Map<string, string[]>();
  for (const a of (data ?? []) as unknown as Pendiente[]) {
    const c = a.convenios_pago;
    const { data: mio } = await db
      .from("convenio_avisos")
      .update({ correo_en: new Date().toISOString(), correo_intentos: a.correo_intentos + 1 })
      .eq("convenio_id", a.convenio_id)
      .eq("clave", a.clave)
      .is("correo_en", null)
      .select("clave");
    if (!mio?.length) continue;
    if (!respuesta.has(c.condominio_id)) respuesta.set(c.condominio_id, await responderA(c.condominio_id));
    const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">${escapar(c.condominios.nombre)}</h2>
    <p>Hola ${escapar(c.propietario ?? "")},</p>
    <p>${escapar(a.cuerpo)}</p>
    <p>Puedes ver tu convenio y avisar tus pagos en <a href="${URL_SITIO}/residente/convenio">${URL_SITIO}</a>.</p>
    <p style="font-size:12px;color:#3b4660">Si todavía no tienes cuenta o hay algo que aclarar, contesta este correo. Enviado por SAC Condomia.</p></div>`;
    const r = await enviarCorreo([c.correo!], `${a.titulo} · Casa ${c.unidad}`, html, undefined, respuesta.get(c.condominio_id));
    if (r.ok) enviados++;
    else {
      fallidos++;
      await db.from("convenio_avisos").update({ correo_en: null }).eq("convenio_id", a.convenio_id).eq("clave", a.clave);
    }
    await new Promise((ok) => setTimeout(ok, 600));
  }
  return { enviados, fallidos };
}
