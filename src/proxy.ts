import { createServerClient, DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { dentroDeLaApp, esPaginaDeVenta } from "@/lib/app-celular-servidor";
import { DIAS_SESION_RESIDENTE, HORAS_SESION, soloResidente } from "@/lib/sesion";

const PUBLICAS = ["/", "/plataforma", "/robots.txt", "/sitemap.xml", "/opengraph-image", "/login", "/recuperar", "/privacidad", "/terminos", "/eliminar-cuenta", "/registro", "/api/mercadopago/webhook", "/api/stripe/webhook", "/api/cron/retencion", "/api/cron/cartera", "/api/cron/cobranza", "/api/cron/mensual", "/api/cron/reportes", "/api/cron/respaldo", "/api/cron/servicios", "/api/cron/tags", "/api/cron/comunicados", "/api/cron/convenios", "/api/cron/onedrive", "/api/cron/recordatorio-fondo", "/api/push/despachar", "/api/interfon/suena", "/sw.js"];

export async function proxy(request: NextRequest) {
  // La ruta viaja como encabezado para que contextoRol bloquee los módulos apagados.
  const cabeceras = new Headers(request.headers);
  cabeceras.set("x-pathname", request.nextUrl.pathname);
  let response = NextResponse.next({ request: { headers: cabeceras } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: cabeceras } });
          list.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  // La sesión dura como máximo 24 horas desde el inicio de sesión (con contraseña o con huella), o 30 días si la persona es solo residente.
  // La renovación del token no la extiende. La fecha y los roles se leen de Supabase, no de algo que guarde el navegador.
  const inicio = user?.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
  const horas = Number.isFinite(inicio) ? (Date.now() - inicio) / 3600_000 : 0;
  if (user && pathname !== "/login" && horas > HORAS_SESION) {
    const salir = (motivo: string) => {
      const salida = NextResponse.redirect(new URL(`/login?${motivo}${pathname === "/invitacion" ? "&invitacion=1" : ""}`, request.url));
      response.cookies.getAll().forEach((c) => salida.cookies.set(c));
      return salida;
    };
    let larga = false;
    if (horas <= DIAS_SESION_RESIDENTE * 24) {
      const [perfil, inscripciones] = await Promise.all([
        supabase.from("perfiles").select("es_superadmin").eq("id", user.id).maybeSingle(),
        supabase.from("inscripciones").select("rol, comite").eq("user_id", user.id).eq("estado", "activo"),
      ]);
      // Si la base no contesta no se deja pasar, pero tampoco se cierra la sesión: basta con volver a intentar.
      if (perfil.error || inscripciones.error) return salir("reintentar=1");
      larga = soloResidente(inscripciones.data, !!perfil.data?.es_superadmin);
    }
    if (!larga) {
      await supabase.auth.signOut();
      return salir("expirada=1");
    }
  }
  if (!user && !PUBLICAS.includes(pathname) && !pathname.startsWith("/pase/") && !pathname.startsWith("/encuesta/") && !pathname.startsWith("/administracion-condominios/") && pathname !== "/prueba") {
    // El login regresa a /invitacion después de entrar; sin esto se perdía el camino para usar el código.
    return NextResponse.redirect(new URL(pathname === "/invitacion" ? "/login?invitacion=1" : "/login", request.url));
  }
  if (esPaginaDeVenta(pathname) && dentroDeLaApp(request.headers.get("user-agent"))) {
    const salida = NextResponse.redirect(new URL(user ? "/panel" : "/login", request.url));
    response.cookies.getAll().forEach((c) => salida.cookies.set(c));
    return salida;
  }
  // Safari puede borrar a los 7 días las cookies que escribe el navegador (el inicio de sesión lo hace); al abrir una página,
  // el servidor las vuelve a escribir con los mismos datos para que la sesión del residente llegue a sus 30 días.
  if (user && request.headers.get("accept")?.includes("text/html")) {
    for (const { name, value } of request.cookies.getAll()) {
      if (/^sb-.+-auth-token(\.\d+)?$/.test(name) && value && !response.cookies.has(name)) response.cookies.set(name, value, DEFAULT_COOKIE_OPTIONS);
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|\\.well-known/assetlinks\\.json|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|mp4|apk)$).*)"],
};
