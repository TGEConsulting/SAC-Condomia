"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
import { plantillaEstadoCuenta } from "@/lib/estado-cuenta-correo";
import { prepararEstados } from "@/lib/estados";
import { hoyISO } from "@/lib/fechas";
import { MESES } from "@/lib/finanzas";

const RUTA = "/admin/cobranza/estados";
const LOTE = 25;
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Envía por correo el estado de cuenta de las unidades con saldo, en lotes. No repite a quien ya lo recibió en el mes. */
export async function enviarEstadosDeCuenta(formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  if (formData.get("confirmo") !== "on") aviso("error", "Marca la casilla para confirmar el envío.");
  if (!correoConfigurado()) aviso("error", "El envío de correo no está configurado en el servidor.");

  const hoy = hoyISO();
  const periodo = `${hoy.slice(0, 7)}-01`;
  const etiqueta = `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`;
  const { data: cuenta } = await supabase.from("cuentas").select("banco, titular, clabe").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).not("clabe", "is", null).order("creado_en").limit(1).maybeSingle();
  const pago = cuenta?.clabe ? { banco: cuenta.banco as string | null, titular: cuenta.titular as string | null, clabe: cuenta.clabe as string } : null;

  const { pendientes } = await prepararEstados(supabase, condominioId, periodo, hoy);
  let enviados = 0;
  let fallidos = 0;
  let unidades = 0;
  const responder = await responderA(condominioId);
  for (const u of pendientes.slice(0, LOTE)) {
    unidades++;
    for (const d of u.destinatarios) {
      const { asunto, html } = plantillaEstadoCuenta({ condominio: condominio.nombre, logoUrl: condominio.logo_url, unidad: u.unidad, nombre: d.nombre, periodo: etiqueta, filas: u.filas, pago });
      const r = await enviarCorreo([d.correo], asunto, html, undefined, responder);
      await supabase
        .from("envios_estado_cuenta")
        .upsert({ condominio_id: condominioId, periodo, unidad: u.unidad, correo: d.correo, estado: r.ok ? "enviado" : "fallido", detalle: r.ok ? null : (r.detalle ?? "Error al enviar"), enviado_en: new Date().toISOString() }, { onConflict: "condominio_id,periodo,unidad,correo" });
      if (r.ok) enviados++;
      else fallidos++;
      await new Promise((ok) => setTimeout(ok, 600)); // el servicio de correo limita los envíos por segundo
    }
  }
  revalidatePath(RUTA);
  const quedan = Math.max(0, pendientes.length - unidades);
  aviso(fallidos ? "error" : "ok", `Se enviaron ${enviados} correos (${unidades} unidades)${fallidos ? `; ${fallidos} fallaron` : ""}. Quedan ${quedan} unidades por enviar.`);
}
