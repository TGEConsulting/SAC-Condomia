import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { paseDeVoz, vozActiva, vozConfigurada } from "@/lib/voz";
import type { Lado } from "@/lib/interfon";

const error = (texto: string, status: number) => NextResponse.json({ error: texto }, { status });

/** ¿Este equipo usa ahora el perfil de vigilante del condominio de la llamada? */
async function conPerfilDeVigilante(supabase: SupabaseClient, usuario: string, inscripcion: string | undefined, condominio: string) {
  if (!inscripcion) return false;
  const { data } = await supabase.from("inscripciones").select("condominio_id").eq("id", inscripcion).eq("user_id", usuario).eq("estado", "activo").eq("rol", "vigilante").maybeSingle();
  return data?.condominio_id === condominio;
}

/**
 * Hablar en una llamada de la caseta. Con `contestar`, el residente la contesta y recibe su pase; sin él, pide pase quien ya
 * es parte de la conversación (la caseta, o la casa si se le cortó). La base decide quién puede; aquí solo se firma el pase.
 */
export async function POST(request: NextRequest) {
  // Solo la propia app: otra página no puede contestar por un residente con sesión ni abrir su conversación.
  if (request.headers.get("origin") !== request.nextUrl.origin && request.headers.get("sec-fetch-site") !== "same-origin") {
    return error("Origen no permitido", 403);
  }
  if (!vozConfigurada()) return error("La voz no está activa", 404);
  const cuerpo = (await request.json().catch(() => null)) as { llamada?: unknown; contestar?: unknown } | null;
  const llamada = cuerpo?.llamada;
  if (typeof llamada !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(llamada)) return error("Datos inválidos", 400);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return error("Sin sesión", 401);
  // La voz se enciende por condominio: antes de contestar, para no dejar una llamada tomada sin conversación.
  const { data: deLlamada } = await supabase.from("interfon_llamadas").select("condominio_id").eq("id", llamada).maybeSingle();
  if (!deLlamada) return NextResponse.json({ resultado: "terminada" }, { status: 409 }); // no es de su casa ni de su condominio
  const { data: condominio } = await supabase.from("condominios").select("modulos").eq("id", deLlamada.condominio_id).maybeSingle();
  if (!vozActiva(condominio?.modulos)) return error("La voz no está activa", 404);

  if (cuerpo?.contestar === true) {
    const { data, error: fallo } = await supabase.rpc("interfon_contestar", { p_llamada: llamada });
    if (fallo) return error("No se pudo contestar", 409);
    const { resultado } = data as { resultado: string };
    if (resultado !== "ok") return NextResponse.json({ resultado }, { status: 409 });
  }
  const { data, error: fallo } = await supabase.rpc("interfon_voz", { p_llamada: llamada });
  if (fallo) return error("Sin respuesta", 503);
  const turno = (data as { lado: Lado; segundos: number }[] | null)?.[0];
  if (!turno) return NextResponse.json({ resultado: "terminada" }, { status: 409 });
  // La base decide si la cuenta puede hablar; el lado lo da el perfil que usa este equipo. Quien es vigilante y también vive en la
  // casa que contestó sería «la casa» en sus dos equipos, y al entrar el segundo saldría el primero.
  let lado = turno.lado;
  if (cuerpo?.contestar !== true) {
    if (await conPerfilDeVigilante(supabase, user.id, request.cookies.get("inscripcion_activa")?.value, deLlamada.condominio_id)) lado = "caseta";
    else if (lado === "caseta") return NextResponse.json({ resultado: "terminada" }, { status: 409 });
  }
  const pase = await paseDeVoz(llamada, lado, turno.segundos);
  return NextResponse.json({ resultado: "ok", ...pase }, { headers: { "Cache-Control": "no-store" } });
}
