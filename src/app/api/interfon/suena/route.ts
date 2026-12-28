import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";

/**
 * ¿La llamada sigue sonando? Lo pregunta public/sw.js antes de cada repetición, para callarse en cuanto alguien responde.
 * No pide sesión: el celular tiene que callarse aunque la suya haya vencido. Quien pregunta ya conoce el identificador
 * (al azar, solo viaja en el aviso) y solo se entera de si suena o no: ni casa, ni visitante, ni quién respondió.
 */
export async function GET(request: NextRequest) {
  // `casa`: es una casa que llama a la caseta; `id`: la caseta que llama a una casa.
  const casa = request.nextUrl.searchParams.get("casa");
  const id = casa ?? request.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  if (casa) {
    const { data, error } = await adminClient().from("interfon_devoluciones").select("estado, expira_en").eq("id", casa).maybeSingle();
    if (error) return NextResponse.json({ error: "Sin respuesta" }, { status: 503 });
    const suena = data?.estado === "llamando" && Date.parse(data.expira_en) > Date.now();
    return NextResponse.json({ suena, perdida: !suena && ["llamando", "sin_respuesta", "cancelada"].includes(data?.estado) }, { headers: { "Cache-Control": "no-store" } });
  }
  const { data, error } = await adminClient().from("interfon_llamadas").select("estado, expira_en, contestada_en").eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "Sin respuesta" }, { status: 503 });
  // Si alguien de la casa ya la contestó, los demás celulares se callan y quitan el aviso.
  const espera = data?.estado === "llamando" && !data.contestada_en;
  const suena = espera && Date.parse(data.expira_en) > Date.now();
  // Perdida: todavía se puede responder tarde, así que el aviso conserva sus botones.
  const perdida = !suena && (espera || data?.estado === "sin_respuesta");
  return NextResponse.json({ suena, perdida }, { headers: { "Cache-Control": "no-store" } });
}
