import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLICAS = ["/", "/plataforma", "/robots.txt", "/sitemap.xml", "/opengraph-image", "/login", "/recuperar", "/privacidad", "/terminos", "/registro", "/api/mercadopago/webhook", "/api/stripe/webhook", "/api/stripe/suscripciones", "/api/cron/retencion", "/api/cron/cobranza", "/api/cron/mensual", "/api/cron/reportes", "/api/cron/respaldo", "/api/cron/servicios", "/api/cron/tags", "/api/push/despachar", "/sw.js"];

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
  // La sesión dura como máximo 24 horas desde el inicio de sesión (la renovación del token no la extiende).
  const inicio = user?.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
  if (user && pathname !== "/login" && Number.isFinite(inicio) && Date.now() - inicio > 24 * 3600 * 1000) {
    await supabase.auth.signOut();
    const salida = NextResponse.redirect(new URL(pathname === "/invitacion" ? "/login?expirada=1&invitacion=1" : "/login?expirada=1", request.url));
    response.cookies.getAll().forEach((c) => salida.cookies.set(c));
    return salida;
  }
  if (!user && !PUBLICAS.includes(pathname) && !pathname.startsWith("/pase/") && !pathname.startsWith("/encuesta/") && !pathname.startsWith("/administracion-condominios/") && pathname !== "/prueba") {
    // El login regresa a /invitacion después de entrar; sin esto se perdía el camino para usar el código.
    return NextResponse.redirect(new URL(pathname === "/invitacion" ? "/login?invitacion=1" : "/login", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
