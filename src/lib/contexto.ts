import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { clienteEstricto } from "@/lib/supabase/estricto";
import { moduloActivo, moduloDeRuta } from "@/lib/modulos";

export type Rol = "administrador" | "vigilante" | "residente" | "comite" | "proveedor" | "contador";

export const RUTA_POR_ROL: Record<Rol, string> = {
  administrador: "/admin",
  vigilante: "/vigilante",
  residente: "/residente",
  // El comité ya no tiene pantallas propias: es un residente con acceso al reporte financiero.
  comite: "/residente",
  proveedor: "/proveedor",
  contador: "/contador",
};

/** Sesión + inscripción activa. Exige que el rol esté entre los permitidos. */
export async function contextoRol(permitidos: Rol[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const id = (await cookies()).get("inscripcion_activa")?.value;
  if (!id) redirect("/seleccionar-condominio");

  const { data: ins } = await supabase
    .from("inscripciones")
    .select("condominio_id, rol, unidad, presidente, comite, condominios(nombre, estatus, modulos, logo_ruta)")
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("estado", "activo")
    .single();
  if (!ins) redirect("/seleccionar-condominio");

  // Comité = residente con marca de comité (las inscripciones antiguas con rol «comite» se tratan igual).
  const comite = ins.rol === "comite" || !!ins.comite;
  const rol = (ins.rol === "comite" ? "residente" : ins.rol) as Rol;
  // Presidente = administrador con marca: además de administrar, aprueba y paga los gastos.
  const presidente = rol === "administrador" && !!ins.presidente;
  if (!permitidos.includes(rol) && !(comite && permitidos.includes("comite"))) redirect(RUTA_POR_ROL[rol]);

  const condo = ins.condominios as unknown as {
    nombre: string;
    estatus: string;
    modulos: Record<string, boolean>;
    logo_ruta: string | null;
  };
  if (condo.estatus === "suspendido") redirect("/seleccionar-condominio");

  // Módulo apagado desde el Panel maestro: bloquea sus pantallas y las acciones enviadas desde ellas.
  const cabeceras = await headers();
  const ruta = cabeceras.get("x-pathname");
  const modulo = ruta ? moduloDeRuta(ruta) : null;
  if (modulo && !moduloActivo(condo.modulos, modulo)) redirect(`/modulo-no-disponible?m=${modulo}`);

  // Administrador y contador: una lectura que falla se avisa en pantalla; en los formularios cada acción avisa de su error.
  const estricto = (rol === "administrador" || rol === "contador") && !cabeceras.has("next-action");

  return {
    supabase: estricto ? clienteEstricto(supabase) : supabase,
    /** Sin aviso de fallo: para adornos (contadores, nombre) que no deben tumbar la pantalla. */
    supabaseBase: supabase,
    user,
    condominioId: ins.condominio_id,
    unidad: ins.unidad as string | null,
    rol,
    presidente,
    comite,
    condominio: {
      ...condo,
      logo_url: condo.logo_ruta ? supabase.storage.from("logos").getPublicUrl(condo.logo_ruta).data.publicUrl : null,
    },
  };
}

export const contextoAdmin = () => contextoRol(["administrador"]);

/** Solo el Presidente (administrador con marca de Presidente). */
export async function contextoPresidente() {
  const c = await contextoAdmin();
  if (!c.presidente) redirect(`/admin/gastos?error=${encodeURIComponent("Solo el Presidente puede aprobar y pagar gastos.")}`);
  return c;
}
