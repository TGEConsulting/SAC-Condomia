import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { darPalabra, hayLugar, HORAS_SALA, identidadDe, paseDeSala, pedirPalabra, videoActivo } from "@/lib/asamblea-video";

const esId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const error = (texto: string, status: number) => NextResponse.json({ error: texto }, { status });

/**
 * La sala de una Asamblea. «entrar» da el pase; «mano» pide o retira la palabra; «palabra» la da o la quita (solo administración).
 * De qué lado entra cada quien lo dice el perfil que usa este equipo: la administración modera y una casa vota.
 */
export async function POST(request: NextRequest) {
  // Solo la propia app: otra página no puede entrar a la sala con la sesión de un residente.
  if (request.headers.get("origin") !== request.nextUrl.origin && request.headers.get("sec-fetch-site") !== "same-origin") return error("Origen no permitido", 403);
  const cuerpo = (await request.json().catch(() => null)) as { asamblea?: unknown; accion?: unknown; valor?: unknown; identidad?: unknown } | null;
  const asamblea = cuerpo?.asamblea;
  if (!esId(asamblea)) return error("Datos inválidos", 400);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return error("Tu sesión terminó. Vuelve a entrar a Condomia.", 401);
  const inscripcion = request.cookies.get("inscripcion_activa")?.value;
  const [{ data: a }, { data: yo }] = await Promise.all([
    supabase.from("asambleas").select("condominio_id, estado, video_abierta_en").eq("id", asamblea).maybeSingle(),
    esId(inscripcion) ? supabase.from("inscripciones").select("condominio_id, rol, unidad").eq("id", inscripcion).eq("user_id", user.id).eq("estado", "activo").maybeSingle() : { data: null },
  ]);
  if (!a || !yo || yo.condominio_id !== a.condominio_id) return error("No encontramos esa Asamblea en tu condominio.", 404);
  const { data: condominio } = await supabase.from("condominios").select("modulos").eq("id", a.condominio_id).maybeSingle();
  if (!videoActivo(condominio?.modulos)) return error("La videoconferencia no está activa en este condominio.", 404);

  const mesa = yo.rol === "administrador";
  const casa = yo.rol === "residente" ? (yo.unidad as string | null) : null;
  if (!mesa && !casa) return error("Entra con el perfil de tu casa para participar en la Asamblea.", 403);
  const quedan = a.video_abierta_en ? Math.floor((Date.parse(a.video_abierta_en) + HORAS_SALA * 3600_000 - Date.now()) / 1000) : 0;
  if (quedan <= 0 || !["programada", "en_curso"].includes(a.estado)) return error("La videoconferencia no está abierta.", 409);
  const identidad = identidadDe(asamblea, user.id, mesa ? null : casa);

  try {
    if (cuerpo?.accion === "entrar") {
      if (!mesa) {
        if (!(await hayLugar(asamblea, identidad))) return error("La videoconferencia está llena. Puedes votar aquí mismo cuando se abra cada punto.", 409);
        // La base vuelve a revisar todo y deja registrada la asistencia de la casa.
        const { error: fallo } = await supabase.rpc("asamblea_video_entrar", { p_asamblea: asamblea, p_unidad: casa });
        if (fallo) return error(fallo.code === "P0001" ? fallo.message : "No se pudo entrar. Intenta otra vez.", 409);
      }
      return NextResponse.json(await paseDeSala(asamblea, identidad, quedan), { headers: { "Cache-Control": "no-store" } });
    }
    if (cuerpo?.accion === "mano" && !mesa) await pedirPalabra(asamblea, identidad, cuerpo.valor === true);
    else if (cuerpo?.accion === "palabra" && mesa && typeof cuerpo.identidad === "string" && /^casa-.{1,40}-[0-9a-f]{8}$/.test(cuerpo.identidad)) await darPalabra(asamblea, cuerpo.identidad, cuerpo.valor === true);
    else return error("Datos inválidos", 400);
    return NextResponse.json({ ok: true });
  } catch {
    return error("No se pudo. Intenta otra vez.", 503);
  }
}
