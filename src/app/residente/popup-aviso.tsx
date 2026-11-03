import type { SupabaseClient } from "@supabase/supabase-js";
import { AvisoTexto } from "@/app/aviso-texto";
import { conVenceEfectivo } from "@/lib/cuotas";
import { hoyISO } from "@/lib/fechas";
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
  if (!porFirmar && cuotasVencidas < 0.01 && fondoVencido < 0.01) return null;

  return (
    <PopupAviso
      clave={`popup-inicio-${user.id}`}
      avisoId={porFirmar ? aviso!.id : null}
      titulo={aviso?.titulo ?? "Adeudo vencido"}
      nombre={perfil?.nombre ?? ""}
      unidad={unidad}
      correo={user.email ?? ""}
      telefono={c?.celular ?? c?.telefono ?? ""}
      cuotasVencidas={cuotasVencidas}
      fondoVencido={fondoVencido}
    >
      {porFirmar ? <AvisoTexto contenido={aviso!.contenido} /> : null}
    </PopupAviso>
  );
}
