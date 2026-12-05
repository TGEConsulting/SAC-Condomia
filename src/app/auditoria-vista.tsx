import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fechaHora } from "@/lib/fechas";
import { BuscadorTabla } from "@/app/admin/componentes";
import { celda, Etiqueta, Tabla, Titulo } from "@/app/admin/ui";

const ENTIDADES: Record<string, string> = {
  pago: "Pagos",
  cuota: "Cuotas",
  gasto: "Gastos",
  ingreso: "Otros ingresos",
  traspaso: "Traspasos",
  unidad: "Unidades",
  cuenta: "Cuentas",
  reglas: "Reglas de cobranza",
  contacto: "Directorio",
  periodo: "Cierres de periodo",
  sos: "Alertas SOS",
  sesion: "Ingresos",
};
const CAMPOS: Record<string, string> = {
  concepto: "Concepto", monto: "Monto", recargo: "Recargo", vence: "Vencimiento", recargo_condonado: "Recargo condonado",
  cancelada_en: "Cancelada", fecha: "Fecha", estado: "Estado", categoria_id: "Categoría", cuenta_id: "Cuenta", tipo: "Tipo",
  cuota_mensual: "Cuota mensual", propietario: "Propietario", activa: "Activa", coeficiente: "Coeficiente", nombre: "Nombre",
  saldo_inicial: "Saldo inicial", fecha_saldo: "Fecha del saldo", banco: "Banco", titular: "Titular", clabe: "CLABE",
  recibe_pagos: "Mostrar a residentes", dias_antes: "Días de aviso", canales: "Canales", recargo_tipo: "Tipo de recargo",
  recargo_valor: "Valor del recargo", dias_gracia: "Días de gracia", auto_generar_cuotas: "Generar cuotas solas",
  dia_generacion: "Día de generación", dia_vencimiento: "Día de vencimiento", auto_recargos: "Recargos automáticos",
  auto_recordatorios: "Recordatorios automáticos", motivo: "Motivo", atendida: "Atendida", rol: "Rol", unidad: "Unidad",
};
const TONO: Record<string, string> = { crear: "verde", editar: "azul", eliminar: "rojo", cerrar: "gris", reabrir: "ambar", ingreso: "azul" };
const VERBO: Record<string, string> = { crear: "Creó", editar: "Modificó", eliminar: "Eliminó", cerrar: "Cerró", reabrir: "Reabrió", ingreso: "Ingresó" };

const valor = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "sí" : "no") : Array.isArray(v) ? v.join(", ") : String(v));

/** Bitácora de cambios hechos por personas. La ven el administrador (y el Presidente) y el contador. */
export async function VistaAuditoria({ supabase, condominioId, entidad, base }: { supabase: SupabaseClient; condominioId: string; entidad?: string; base: string }) {
  let q = supabase.from("auditoria").select("id, user_id, entidad, accion, resumen, detalle, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(300);
  if (entidad && entidad in ENTIDADES) q = q.eq("entidad", entidad);
  const { data } = await q;
  const filas = data ?? [];
  const ids = [...new Set(filas.map((f) => f.user_id).filter(Boolean))] as string[];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));

  return (
    <>
      <Titulo>Bitácora de cambios</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Registro de lo que hacen las personas en la administración: pagos, cuotas, recargos condonados, gastos, unidades, cuentas y cierres de periodo, además de los ingresos de usuarios al condominio (una marca cada 10 minutos por persona). Se muestran los últimos 300 movimientos. Los procesos automáticos tienen su propia bitácora en Cobranza.
      </p>
      <nav aria-label="Filtrar por tipo" className="mb-4 flex flex-wrap gap-2">
        {[["", "Todo"], ...Object.entries(ENTIDADES)].map(([k, v]) => (
          <Link
            key={k}
            href={k ? `${base}?entidad=${k}` : base}
            aria-current={(entidad ?? "") === k ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${(entidad ?? "") === k ? "bg-green text-[#132c4b]" : "bg-surface"}`}
          >
            {v}
          </Link>
        ))}
      </nav>
      <BuscadorTabla tabla="tabla-auditoria" placeholder="Buscar persona, unidad o concepto…" />
      <div id="tabla-auditoria">
        <Tabla columnas={["Fecha", "Persona", "Acción", "Qué", "Detalle"]} vacio="Aún no hay movimientos registrados.">
          {filas.map((f) => {
            const cambios = (f.detalle ?? {}) as Record<string, { antes?: unknown; despues?: unknown } | string>;
            return (
              <tr key={f.id}>
                <td className={`${celda} whitespace-nowrap`}>{fechaHora(f.creado_en)}</td>
                <td className={celda}>{(f.user_id && nombres.get(f.user_id)) || "—"}</td>
                <td className={celda}>
                  <Etiqueta tono={TONO[f.accion] ?? "gris"}>{VERBO[f.accion] ?? f.accion}</Etiqueta>
                </td>
                <td className={celda}>
                  <span className="text-xs text-mute">{ENTIDADES[f.entidad] ?? f.entidad}</span>
                  <br />
                  {f.resumen}
                </td>
                <td className={`${celda} text-xs`}>
                  {Object.entries(cambios).map(([campo, v]) => (
                    <p key={campo}>
                      <strong>{CAMPOS[campo] ?? campo}:</strong> {typeof v === "object" && v !== null ? `${valor(v.antes)} → ${valor(v.despues)}` : valor(v)}
                    </p>
                  ))}
                </td>
              </tr>
            );
          })}
        </Tabla>
      </div>
    </>
  );
}
