"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/unidades/bloqueadas";
const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Una fecha AAAA-MM-DD válida, o null cuando el campo se deja vacío (sin bloqueo). */
function fecha(f: FormData, k: string): string | null | undefined {
  const v = String(f.get(k) ?? "").trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || v < "2020-01-01" || v > "2100-12-31") return undefined;
  return v;
}

/** Guarda desde cuándo se bloquean reservaciones y pases por cada tipo de cuota. Campo vacío = no se bloquea por ese concepto. */
export async function guardarFechasBloqueo(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ord = fecha(formData, "ordinarias");
  const ext = fecha(formData, "extraordinarias");
  const f1 = fecha(formData, "fondo");
  const f2 = fecha(formData, "fondo_segunda");
  if (ord === undefined || ext === undefined || f1 === undefined || f2 === undefined) volver("error", "Revisa las fechas: usa el selector de fecha o deja el campo vacío.");
  const meses = Math.trunc(Number(String(formData.get("meses") ?? "")));
  if (!(meses >= 1 && meses <= 36)) volver("error", "Indica cuántos meses vencidos bloquean (de 1 a 36).");
  const umbral = Math.round(Number(String(formData.get("umbral") ?? "").replace(/[$,\s]/g, "")) * 100) / 100;
  if (!(umbral >= 0) || umbral > 1000000) volver("error", "Escribe el monto de la segunda mitad del fondo de reserva.");
  if (f1 && f2 && f2 < f1) volver("error", "El bloqueo de quien solo debe la segunda mitad no puede empezar antes que el de quien debe más.");
  const { error } = await supabase
    .from("cobranza_reglas")
    .update({ bloqueo_ordinarias_desde: ord, bloqueo_extraordinarias_desde: ext, bloqueo_fondo_desde: f1, bloqueo_fondo_segunda_desde: f2, bloqueo_fondo_umbral: umbral, bloqueo_ordinarias_meses: meses })
    .eq("condominio_id", condominioId);
  if (error) volver("error", "No se pudieron guardar las fechas.");
  revalidatePath(RUTA);
  revalidatePath("/residente", "layout");
  volver("ok", "Fechas de bloqueo guardadas. Ya aplican a reservaciones y pases.");
}

/** Marca o quita el convenio de pago a plazos de una unidad: uno para el saldo de morosidad y otro para el fondo de reserva. */
export async function alternarConvenio(unidad: string, tipo: "morosidad" | "fondo", valor: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const columna = tipo === "fondo" ? "convenio_fondo" : "convenio_pago";
  const { error } = await supabase.from("unidades").update({ [columna]: valor }).eq("condominio_id", condominioId).eq("numero", unidad);
  if (error) volver("error", "No se pudo guardar el convenio.");
  revalidatePath(RUTA);
  revalidatePath("/residente", "layout");
  const concepto = tipo === "fondo" ? "fondo de reserva" : "morosidad";
  volver("ok", valor ? `Unidad ${unidad}: convenio de ${concepto} activado, ya no se bloquea por ese concepto.` : `Unidad ${unidad}: convenio de ${concepto} quitado, vuelve a aplicar el bloqueo.`);
}
