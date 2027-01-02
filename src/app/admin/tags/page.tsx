import { contextoAdmin } from "@/lib/contexto";
import { GestionTags, type ResidenteOpcion, type TagFila } from "@/components/GestionTags";
import { mxn } from "@/lib/finanzas";
import { preciosDe } from "@/lib/tags-aviso";
import { BotonEnvio } from "../componentes";
import { guardarPreciosTags } from "../tags-acciones";
import { Aviso, campo, Titulo } from "../ui";

export const metadata = { title: "Tags de acceso · Administración" };

export default async function Tags({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: unidades }, { data: insc }, { data: tags }, { data: reglas }] = await Promise.all([
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId).eq("activa", true),
    supabase.from("inscripciones").select("user_id, unidad").eq("condominio_id", condominioId).eq("rol", "residente").eq("estado", "activo").not("unidad", "is", null),
    supabase
      .from("tags_acceso")
      .select("id, unidad, tipo, nombre_residente, card_no, estado, sincronizado_hikvision, error_sincronizacion")
      .eq("condominio_id", condominioId)
      .neq("estado", "inactivo")
      .order("unidad"),
    supabase.from("cobranza_reglas").select("precio_tag_peatonal, precio_tag_vehicular").eq("condominio_id", condominioId).maybeSingle(),
  ]);
  const precios = preciosDe({ peatonal: reglas?.precio_tag_peatonal, vehicular: reglas?.precio_tag_vehicular });
  const resumen = [precios.peatonal !== null && `peatonal ${mxn(precios.peatonal)}`, precios.vehicular !== null && `vehicular ${mxn(precios.vehicular)}`].filter(Boolean).join(" · ");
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
      <Aviso ok={ok} error={error} />
      <details className="mb-6 max-w-3xl border-2 border-navy bg-surface">
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 font-extrabold"><span>Precio de los tags nuevos <span className="block text-sm font-normal text-mute">{resumen || "Los residentes todavía no pueden pedirlos"}</span></span></summary>
        <form action={guardarPreciosTags} className="grid gap-3 border-t border-line p-4 sm:grid-cols-3 sm:items-end">
          <p className="text-sm text-mute sm:col-span-3">El residente los ve al avisar un pago y puede agregar los que pagó. Deja vacío el que no quieras ofrecer. El dinero de los tags entra al fondo de reserva.</p>
          <label className="block text-sm font-semibold">
            Tag peatonal (MXN)
            <input name="peatonal" type="number" min={1} max={100000} step="0.01" inputMode="decimal" defaultValue={precios.peatonal ?? ""} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Tag vehicular (MXN)
            <input name="vehicular" type="number" min={1} max={100000} step="0.01" inputMode="decimal" defaultValue={precios.vehicular ?? ""} className={campo} />
          </label>
          <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija">Guardar precios</BotonEnvio>
        </form>
      </details>
      <GestionTags unidades={orden} residentes={residentes} tags={filas} />
    </>
  );
}
