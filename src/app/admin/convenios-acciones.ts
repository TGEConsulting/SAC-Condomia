"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { leerCalendario, motivoDe } from "@/lib/convenios";
import { enviarAvisosConvenio } from "@/lib/convenios-correo";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/admin/cobranza/convenios";
const volver = (ruta: string, tipo: "ok" | "error", mensaje: string): never => redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${tipo}=${encodeURIComponent(mensaje)}`);
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const entero = (f: FormData, k: string) => (texto(f, k) === null ? null : Math.trunc(Number(texto(f, k))));

function terminar(id?: string) {
  after(async () => {
    if (id) await enviarAvisosConvenio(adminClient(), id).catch(() => null);
    await despacharPush().catch(() => 0);
  });
  revalidatePath(RUTA, "layout");
  revalidatePath("/admin/cobranza/bloqueadas");
}

/** Administración captura el convenio de una casa sin cuenta, o un acuerdo que ya existe en papel. Lo autoriza después el Presidente. */
export async function capturarConvenio(unidad: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const aqui = `${RUTA}/nuevo?unidad=${encodeURIComponent(unidad)}`;
  const propias = formData.get("modo") === "fechas";
  const calendario = propias ? leerCalendario(String(formData.get("calendario") ?? "")) : null;
  if (propias && !calendario) volver(aqui, "error", "Revisa el calendario: un pago por renglón, con fecha y monto. Por ejemplo: 31/01/2027 1,000.00");
  const { data, error } = await supabase.rpc("capturar_convenio", {
    p_condominio: condominioId,
    p_unidad: unidad,
    p_num: propias ? null : entero(formData, "pagos"),
    p_dia: propias ? null : entero(formData, "dia"),
    p_calendario: calendario,
    p_acuerdo: texto(formData, "acuerdo"),
    p_propietario: texto(formData, "propietario"),
    p_correo: texto(formData, "correo"),
  });
  if (error) volver(aqui, "error", motivoDe(error, "No se pudo capturar el convenio."));
  terminar();
  volver(`${RUTA}/${data}`, "ok", "Convenio capturado. Imprímelo, que lo firme el propietario y sube aquí el papel firmado.");
}

const TIPOS: Record<string, [string, (b: Uint8Array) => boolean]> = {
  "application/pdf": ["pdf", (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46],
  "image/jpeg": ["jpg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  "image/png": ["png", (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
};

export async function subirPapelConvenio(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const aqui = `${RUTA}/${id}`;
  const archivo = formData.get("papel");
  if (!(archivo instanceof File) || !archivo.size) return volver(aqui, "error", "Elige la foto o el PDF del convenio firmado.");
  const [ext, valido] = TIPOS[archivo.type] ?? [];
  if (!ext || !valido) return volver(aqui, "error", "El papel firmado debe ser un PDF o una imagen JPG o PNG.");
  if (archivo.size > 4 * 1024 * 1024) volver(aqui, "error", "El archivo pesa más de 4 MB.");
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (!valido(bytes)) volver(aqui, "error", "El archivo no es válido.");
  const ruta = `${condominioId}/convenios/${crypto.randomUUID()}.${ext}`;
  const { error: errSubir } = await supabase.storage.from("evidencias").upload(ruta, bytes, { contentType: archivo.type, upsert: false });
  if (errSubir) volver(aqui, "error", "No se pudo subir el archivo. Inténtalo de nuevo.");
  const { error } = await supabase.rpc("adjuntar_papel_convenio", { p_id: id, p_ruta: ruta });
  if (error) {
    await adminClient().storage.from("evidencias").remove([ruta]);
    volver(aqui, "error", motivoDe(error, "No se pudo guardar el papel firmado."));
  }
  terminar();
  volver(aqui, "ok", "Papel firmado guardado. Ya se puede autorizar.");
}

/** Reglas de convenios del condominio. Los convenios ya firmados conservan los días de espera con que se firmaron. */
export async function guardarReglasConvenio(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const rango = (k: string, min: number, max: number) => {
    const n = entero(formData, k);
    return n !== null && n >= min && n <= max ? n : undefined;
  };
  const max = rango("max", 2, 36);
  const espera = rango("espera", 0, 30);
  const revision = rango("revision", 1, 60);
  const renovar = rango("renovar", 0, 60);
  const marca = texto(formData, "marca_hasta");
  if (max === undefined || espera === undefined || revision === undefined || renovar === undefined) volver(RUTA, "error", "Revisa los números de las reglas.");
  if (marca && (!/^\d{4}-\d{2}-\d{2}$/.test(marca) || Number.isNaN(Date.parse(marca)))) volver(RUTA, "error", "Revisa la fecha de la marca manual.");
  const { data, error } = await supabase
    .from("cobranza_reglas")
    .update({ convenio_max_pagos: max, convenio_dias_espera: espera, convenio_cuotas_revision: revision, convenio_meses_renovar: renovar, convenio_marca_hasta: marca })
    .eq("condominio_id", condominioId)
    .select("condominio_id");
  if (error) volver(RUTA, "error", "No se pudieron guardar las reglas.");
  // Crear aquí la fila dejaría vacías las fechas de bloqueo y desbloquearía a todos
  if (!data?.length) volver(RUTA, "error", "Este condominio todavía no tiene reglas de cobranza. Guárdalas primero en Cobranza › Recordatorios y recargos.");
  revalidatePath(RUTA, "layout");
  revalidatePath("/residente", "layout");
  volver(RUTA, "ok", "Reglas de convenios guardadas.");
}
