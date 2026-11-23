import type { SupabaseClient } from "@supabase/supabase-js";
import { AvisoTexto } from "@/app/aviso-texto";
import { conVenceEfectivo } from "@/lib/cuotas";
import { haceDias, hoyISO } from "@/lib/fechas";
import { urlImagenComunicado } from "@/lib/fotos";
import { PopupAviso } from "./popup-cliente";

/** Al iniciar sesión: adeudo vencido (cuotas y fondo de reserva) para propietarios y residentes, y el aviso de privacidad solo a quien no lo ha firmado. */
export async function PopupInicioSesion({ supabase, user, condominioId, unidad }: { supabase: SupabaseClient; user: { id: string; email?: string | null }; condominioId: string; unidad: string | null }) {
  if (!unidad) return null;
  const [{ data: aviso }, { data: contacto }, { data: perfil }, { data: cuotas }] = await Promise.all([
    supabase.from("avisos_condominio").select("id, titulo, contenido").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle(),
    supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }),
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    supabase.from("cuotas").select("tipo, monto, recargo, monto_pagado, vence, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", unidad).not("estado", "in", "(pagada,cancelada)"),
  ]);
  const c = ((contacto ?? []) as { tipo: string; telefono: string | null; celular: string | null }[])[0];
  let porFirmar = false;
  if (aviso && c?.tipo === "propietario") {
    const { data: firma } = await supabase.from("firmas_aviso").select("aviso_id").eq("aviso_id", aviso.id).eq("user_id", user.id).eq("unidad", unidad).maybeSingle();
    porFirmar = !firma;
  }

  const hoy = hoyISO();
  let cuotasVencidas = 0;
  let fondoVencido = 0;
  for (const q of conVenceEfectivo(cuotas)) {
    if (q.vence >= hoy) continue;
    const saldo = Math.max(0, Number(q.monto) + Number(q.recargo) - Number(q.monto_pagado));
    if (q.tipo === "fondo_reserva") fondoVencido += saldo;
    else cuotasVencidas += saldo;
  }
  cuotasVencidas = Math.round(cuotasVencidas * 100) / 100;
  fondoVencido = Math.round(fondoVencido * 100) / 100;

  // Encuestas publicadas hace menos de un mes que este usuario aún no contesta
  const desde = haceDias(30);
  const [{ data: cuestionarios }, { data: respondidas }, { data: simples }, { data: votos }] = await Promise.all([
    supabase.from("cuestionarios").select("id, titulo, cierra_en, creado_en, notificada_en").eq("condominio_id", condominioId).eq("abierto", true).eq("visible", true).eq("borrador", false),
    supabase.from("cuestionario_respuestas").select("cuestionario_id").eq("user_id", user.id),
    supabase.from("encuestas").select("id, pregunta, creado_en").eq("condominio_id", condominioId).eq("abierta", true).gte("creado_en", desde),
    supabase.from("encuesta_votos").select("encuesta_id").eq("user_id", user.id),
  ]);
  const hechas = new Set((respondidas ?? []).map((r) => r.cuestionario_id));
  const votadas = new Set((votos ?? []).map((v) => v.encuesta_id));
  const encuestas = [
    ...(cuestionarios ?? [])
      .filter((q) => !hechas.has(q.id) && (!q.cierra_en || q.cierra_en >= hoy) && (q.notificada_en ?? q.creado_en) >= desde)
      .map((q) => ({ titulo: q.titulo as string, href: `/residente/cuestionario/${q.id}` })),
    ...(simples ?? []).filter((e) => !votadas.has(e.id)).map((e) => ({ titulo: e.pregunta as string, href: "/residente/comunidad#encuestas" })),
  ];
  // Comunicados que la administración envió por correo en los últimos 14 días
  const { data: recientes } = await supabase
    .from("comunicados")
    .select("titulo, cuerpo, imagen_ruta")
    .eq("condominio_id", condominioId)
    .gte("correo_enviado_en", haceDias(14))
    .order("correo_enviado_en", { ascending: false });
  const comunicados = (recientes ?? []).map((x) => ({ titulo: x.titulo as string, cuerpo: (x.cuerpo as string | null) ?? "", imagen: urlImagenComunicado(x.imagen_ruta as string | null) }));
  if (!porFirmar && cuotasVencidas < 0.01 && fondoVencido < 0.01 && !encuestas.length && !comunicados.length) return null;

  return (
    <PopupAviso
      clave={`popup-inicio-${user.id}`}
      avisoId={porFirmar ? aviso!.id : null}
      titulo={aviso?.titulo ?? "Avisos de la administración"}
      nombre={perfil?.nombre ?? ""}
      unidad={unidad}
      correo={user.email ?? ""}
      telefono={c?.celular ?? c?.telefono ?? ""}
      cuotasVencidas={cuotasVencidas}
      fondoVencido={fondoVencido}
      encuestas={encuestas}
      comunicados={comunicados}
    >
      {porFirmar ? <AvisoTexto contenido={aviso!.contenido} /> : null}
    </PopupAviso>
  );
}
