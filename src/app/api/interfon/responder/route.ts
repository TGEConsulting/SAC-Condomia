import { after, NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { despacharPush } from "@/lib/push";
import { terminarVoz } from "@/lib/voz";

/**
 * Respuesta desde los botones de la notificación (public/sw.js), sin abrir la app. Usa la sesión de quien responde:
 * la base comprueba que sea residente de esa casa. Sin sesión, proxy.ts redirige y el celular abre la app.
 */
export async function POST(request: NextRequest) {
  // Solo la propia app: otra página no puede hacer que un residente con sesión autorice una entrada.
  if (request.headers.get("origin") !== request.nextUrl.origin && request.headers.get("sec-fetch-site") !== "same-origin") {
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  }
  const cuerpo = (await request.json().catch(() => null)) as { llamada?: unknown; autoriza?: unknown } | null;
  if (typeof cuerpo?.llamada !== "string" || !/^[0-9a-f-]{36}$/.test(cuerpo.llamada) || typeof cuerpo.autoriza !== "boolean") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const { data, error } = await supabase.rpc("interfon_responder", { p_llamada: cuerpo.llamada, p_autoriza: cuerpo.autoriza });
  if (error) return NextResponse.json({ error: "No se pudo responder" }, { status: 409 });
  const { llamada } = cuerpo;
  // Al autorizar no se cuelga: siguen hablando hasta que alguien cuelgue o se acabe el tiempo de la llamada.
  after(() => Promise.all([despacharPush().catch(() => 0), (data as { estado?: string } | null)?.estado === "autorizada" ? null : terminarVoz(llamada)]));
  return NextResponse.json(data);
}
