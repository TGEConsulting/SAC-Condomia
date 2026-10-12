import type { SupabaseClient } from "@supabase/supabase-js";

const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

/** Propietarios con correo válido y sin invitación enviada, agrupados por dirección (un correo puede cubrir varias unidades). */
export async function pendientesDeInvitar(supabase: SupabaseClient, condominioId: string, correoAdmin: string | undefined) {
  const { data } = await supabase
    .from("contactos_unidad")
    .select("id, unidad, nombre, correo")
    .eq("condominio_id", condominioId)
    .eq("tipo", "propietario")
    .is("invitado_en", null)
    .not("correo", "is", null);
  const grupos = new Map<string, { nombre: string; filas: { id: string; unidad: string }[] }>();
  type Fila = { id: string; unidad: string; nombre: string; correo: string };
  for (const f of (data ?? []) as Fila[]) {
    const correo = String(f.correo).toLowerCase().trim();
    if (!CORREO_OK.test(correo) || correo === correoAdmin?.toLowerCase()) continue;
    const g = grupos.get(correo) ?? { nombre: f.nombre, filas: [] as { id: string; unidad: string }[] };
    g.filas.push({ id: f.id, unidad: f.unidad });
    grupos.set(correo, g);
  }
  return grupos;
}
