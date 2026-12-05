"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { rutaValida } from "@/lib/fotos";
import { leerProveedor } from "@/lib/proveedores";

const RUTA = "/vigilante/proveedores";
const aviso = (ruta: string, tipo: "ok" | "error" | "pok" | "perror", mensaje: string): never => redirect(`${ruta}?${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");

/** El vigilante da de alta a un proveedor nuevo; queda «por aprobar» hasta que el administrador lo autorice. */
export async function altaProveedorVigilante(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["vigilante"]);
  const d = leerProveedor(formData);
  if ("error" in d) aviso(`${RUTA}/nuevo`, "error", d.error);
  const { error } = await supabase.from("proveedores_autorizados").insert({ condominio_id: condominioId, ...(d as object), estado: "pendiente", registrado_por: user.id });
  revalidatePath(RUTA);
  if (error) aviso(`${RUTA}/nuevo`, "error", "No se pudo dar de alta al proveedor.");
  aviso(RUTA, "ok", "Proveedor dado de alta. El administrador lo revisará; mientras tanto registra su entrada como visita sin QR.");
}

/** Registra la entrada de un proveedor autorizado. Fuera de horario o de sus unidades solo pasa como excepción confirmada. */
export async function entradaProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const unidad = String(formData.get("unidad") ?? "").trim();
  const placa = rutaValida(String(formData.get("foto_placa") ?? ""), condominioId);
  const excepcion = formData.get("excepcion") === "on";
  const { data, error } = await supabase.rpc("registrar_entrada_proveedor", { p_proveedor: id, p_unidad: unidad, p_excepcion: excepcion, p_foto_placa: placa });
  revalidatePath("/vigilante/bitacora");
  // Desde «Validar QR» se regresa a esa misma pantalla.
  const desdeQr = String(formData.get("volver") ?? "") === "/vigilante/validar";
  if (error) aviso(desdeQr ? "/vigilante/validar" : RUTA, desdeQr ? "perror" : "error", mensajeDe(error));
  aviso(desdeQr ? "/vigilante/validar" : RUTA, desdeQr ? "pok" : "ok", `Entrada registrada en la bitácora (${data}).`);
}
