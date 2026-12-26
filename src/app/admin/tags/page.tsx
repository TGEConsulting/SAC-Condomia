import { contextoAdmin } from "@/lib/contexto";
import { GestionTags, type ResidenteOpcion, type TagFila } from "@/components/GestionTags";
import { Titulo } from "../ui";

export const metadata = { title: "Tags de acceso · Administración" };

export default async function Tags() {
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: unidades }, { data: insc }, { data: tags }] = await Promise.all([
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId).eq("activa", true),
    supabase.from("inscripciones").select("user_id, unidad").eq("condominio_id", condominioId).eq("rol", "residente").eq("estado", "activo").not("unidad", "is", null),
    supabase
      .from("tags_acceso")
      .select("id, unidad, tipo, nombre_residente, card_no, estado, sincronizado_hikvision, error_sincronizacion")
      .eq("condominio_id", condominioId)
      .neq("estado", "inactivo")
      .order("unidad"),
  ]);
  const ids = [...new Set((insc ?? []).map((i) => i.user_id))];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombre = new Map((perfiles ?? []).map((p) => [p.id, p.nombre as string]));
  const residentes: ResidenteOpcion[] = (insc ?? []).map((i) => ({ user_id: i.user_id, nombre: nombre.get(i.user_id) ?? "Residente", unidad: i.unidad as string }));
  const orden = [...(unidades ?? [])].sort((a, b) => a.numero.localeCompare(b.numero, "es", { numeric: true }));

  // Unidades en orden numérico (1, 2, 10…), como en el resto de las listas.
  const filas = ((tags ?? []) as TagFila[]).sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }));

  return (
    <>
      <Titulo>Tags de acceso</Titulo>
      <GestionTags unidades={orden} residentes={residentes} tags={filas} />
    </>
  );
}
