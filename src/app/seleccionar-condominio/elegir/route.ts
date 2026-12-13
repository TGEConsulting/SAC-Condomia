import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Fija la inscripción activa y entra al panel. Es una ruta (y no código de la página)
 * porque Next.js solo permite escribir cookies en rutas y acciones, no al dibujar una página.
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  // Solo se acepta una inscripción activa de este mismo usuario
  const { data } = await supabase
    .from("inscripciones")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("estado", "activo")
    .maybeSingle();
  if (!data) return NextResponse.redirect(new URL("/seleccionar-condominio", request.url));

  await supabase.rpc("registrar_ingreso", { p_inscripcion: data.id });
  // Un administrador de un condominio suspendido entra directo a pagar su suscripción.
  const destino = request.nextUrl.searchParams.get("destino") === "suscripcion" ? "/suscripcion" : "/panel";
  const respuesta = NextResponse.redirect(new URL(destino, request.url));
  respuesta.cookies.set("inscripcion_activa", data.id, { httpOnly: true, sameSite: "lax", path: "/" });
  return respuesta;
}
