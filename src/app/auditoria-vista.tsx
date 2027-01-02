import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fechaHora } from "@/lib/fechas";
import { BuscadorTabla } from "@/app/admin/componentes";
import { celda, Etiqueta, Tabla, Titulo } from "@/app/admin/ui";
import { Paginacion } from "@/app/admin/visitas/paginacion";
import { FilaCorta } from "@/app/renglon";

const ENTIDADES: Record<string, string> = {
  pago: "Pagos",
  cuota: "Cuotas",
  gasto: "Gastos",
  ingreso: "Otros ingresos",
  traspaso: "Traspasos",
  unidad: "Unidades",
  cuenta: "Cuentas",
  reglas: "Reglas de cobranza",
  convenio: "Convenios de pago",
  contacto: "Directorio",
  periodo: "Cierres de periodo",
  sos: "Alertas SOS",
  pago_anual: "Pagos anuales",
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
  convenio_max_pagos: "Convenios: pagos como máximo", convenio_dias_espera: "Convenios: días de espera", convenio_cuotas_revision: "Convenios: cuotas para revisión legal",
  anual_desc_enero: "Pago anual: descuento en enero (%)", anual_desc_febrero: "Pago anual: descuento en febrero (%)",
  precio_tag_peatonal: "Precio del tag peatonal", precio_tag_vehicular: "Precio del tag vehicular",
  convenio_meses_renovar: "Convenios: meses para pedir otro", convenio_marca_hasta: "Convenios: último día de la marca manual",
};
const TONO: Record<string, string> = { crear: "verde", editar: "azul", eliminar: "rojo", cerrar: "gris", reabrir: "ambar", ingreso: "azul" };
const VERBO: Record<string, string> = { crear: "Creó", editar: "Modificó", eliminar: "Eliminó", cerrar: "Cerró", reabrir: "Reabrió", ingreso: "Ingresó" };

const valor = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "sí" : "no") : Array.isArray(v) ? v.join(", ") : String(v));

/** Bitácora de cambios hechos por personas. La ve la administración (administrador y Presidente). */
const POR_PAGINA = 30;

export async function VistaAuditoria({ supabase, condominioId, entidad, base, pagina: paginaTexto }: { supabase: SupabaseClient; condominioId: string; entidad?: string; base: string; pagina?: string }) {
  const filtro = entidad && entidad in ENTIDADES ? entidad : "";
  const pagina = Math.max(1, Number.parseInt(paginaTexto ?? "1", 10) || 1);
  let q = supabase.from("auditoria").select("id, user_id, entidad, accion, resumen, detalle, creado_en", { count: "exact" }).eq("condominio_id", condominioId);
  if (filtro) q = q.eq("entidad", filtro);
  const { data, count } = await q
    .order("creado_en", { ascending: false })
    .order("id")
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  const filas = data ?? [];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (filtro) p.set("entidad", filtro);
    if (n > 1) p.set("pagina", String(n));
    const cadena = p.toString();
    return cadena ? `${base}?${cadena}` : base;
  };
  const ids = [...new Set(filas.map((f) => f.user_id).filter(Boolean))] as string[];
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));

  return (
    <>
      <Titulo>Bitácora de cambios</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Registro de lo que hacen las personas en la administración: pagos, cuotas, recargos condonados, gastos, unidades, cuentas y cierres de periodo, además de los ingresos de usuarios al condominio (una marca cada 10 minutos por persona). Se muestran de 30 en 30, del más reciente al más antiguo. Los procesos automáticos tienen su propia bitácora en Cobranza.
      </p>
      <nav aria-label="Filtrar por tipo" className="mb-4 flex flex-wrap gap-2">
        {[["", "Todo"], ...Object.entries(ENTIDADES)].map(([k, v]) => (
          <Link
            key={k}
            href={k ? `${base}?entidad=${k}` : base}
            aria-current={filtro === k ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${filtro === k ? "bg-green text-tinta-fija" : "bg-surface"}`}
          >
            {v}
          </Link>
        ))}
      </nav>
      <p className="mb-3 text-sm font-semibold" role="status">
        {total ? `Mostrando ${(pagina - 1) * POR_PAGINA + 1}–${Math.min(pagina * POR_PAGINA, total)} de ${total} movimientos` : "0 movimientos"}
      </p>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de la bitácora (arriba)" className="mb-3" />
      <BuscadorTabla tabla="tabla-auditoria" placeholder="Buscar en esta página: persona, unidad o concepto…" />
      <div id="tabla-auditoria">
        <Tabla columnas={["Fecha", "Persona", "Acción", "Qué", "Detalle"]} vacio="Aún no hay movimientos registrados.">
          {filas.map((f) => {
            const cambios = (f.detalle ?? {}) as Record<string, { antes?: unknown; despues?: unknown } | string>;
            const lineas = Object.entries(cambios).map(([campo, v]) => (
              <p key={campo} className="break-words">
                <strong>{CAMPOS[campo] ?? campo}:</strong> {typeof v === "object" && v !== null ? `${valor(v.antes)} → ${valor(v.despues)}` : valor(v)}
              </p>
            ));
            return (
              <tr key={f.id}>
                <FilaCorta titulo={f.resumen} detalle={`${fechaHora(f.creado_en)} · ${(f.user_id && nombres.get(f.user_id)) || "Sistema"}`} estado={<Etiqueta tono={TONO[f.accion] ?? "gris"}>{VERBO[f.accion] ?? f.accion}</Etiqueta>} />
                <td className={`${celda} whitespace-nowrap`}>{fechaHora(f.creado_en)}</td>
                <td className={celda}>{(f.user_id && nombres.get(f.user_id)) || "—"}</td>
                <td className={celda}>
                  <Etiqueta tono={TONO[f.accion] ?? "gris"}>{VERBO[f.accion] ?? f.accion}</Etiqueta>
                </td>
                <td className={celda}>
                  <div>
                    <span className="block text-xs text-mute">{ENTIDADES[f.entidad] ?? f.entidad}</span>
                    {f.resumen}
                  </div>
                </td>
                <td className={`${celda} text-xs`}>
                  {lineas.length ? (
                    <>
                      <div className="hidden md:block">{lineas}</div>
                      {/* Celular: el detalle va plegado para que cada movimiento ocupe poco. */}
                      <details className="min-w-0 flex-1 text-left md:hidden">
                        <summary className="con-flecha flex min-h-11 cursor-pointer items-center justify-end text-sm font-semibold">
                          <span className="text-right">
                            {lineas.length} {lineas.length === 1 ? "cambio" : "cambios"}
                          </span>
                        </summary>
                        <div className="space-y-1 pb-1">{lineas}</div>
                      </details>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </Tabla>
      </div>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de la bitácora" className="mt-4" />
    </>
  );
}
