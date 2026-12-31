"use client";

import { useRouter } from "next/navigation";
import { CommandPalette, type Comando } from "@/components/tge";
import { moduloDeRuta } from "@/lib/modulos";
import { enMenu, ITEMS } from "./menu";

/** Palabras de lo que se hace en cada sección, para encontrarla sin saber su nombre. */
const CLAVES: Record<string, string> = {
  "/admin": "inicio tablero indicadores sos",
  "/admin/visitas": "bitácora ingresos salidas pases qr",
  "/admin/tags": "tarjetas coche puerta acceso",
  "/admin/paqueteria": "paquetes recibir repartidor",
  "/admin/interfon": "llamadas mensajes caseta reglas",
  "/admin/rondas": "recorridos puntos vigilante",
  "/admin/incidencias": "reportes quejas fallas asignar cerrar",
  "/admin/proveedores": "contratistas alta servicio",
  "/admin/comunicados": "avisar publicar correo mensaje vecinos",
  "/admin/reservaciones": "apartar alberca salón áreas aprobar reembolso",
  "/admin/encuestas": "votar preguntar cuestionario",
  "/admin/asambleas": "convocatoria acta votación votar voto quórum junta orden del día",
  "/admin/mercado": "anuncios vender comprar",
  "/admin/cobranza": "cobrar cuotas pagar registrar pago recargo morosos adeudo estado de cuenta recibo",
  "/admin/gastos": "pagar gasto registrar aprobar factura comprobante egreso",
  "/admin/finanzas": "estado financiero ingresos morosidad fondos saldos conciliar cuentas",
  "/admin/presupuesto": "planear año capturar",
  "/admin/estados-bancarios": "banco subir pdf firmas",
  "/admin/reportes": "enviar informe mensual residentes morosidad correo recuperación de cartera vencida",
  "/admin/directorio": "invitar propietarios inquilinos correo teléfono contacto",
  "/admin/servicios": "calendario programar limpieza jardinería",
  "/admin/documentos": "reglamento archivos subir",
  "/admin/mantenimiento": "órdenes preventivo equipos",
  "/admin/auditoria": "historial cambios quién hizo",
  "/admin/uso": "estadísticas pantallas visitas posthog celular cuántos usan",
  "/admin/configuracion": "logo datos condominio",
  "/admin/soporte": "ayuda ticket problema",
};
/** Pantallas que no están en el menú, pero que se buscan por lo que se hace en ellas. */
const DENTRO: { href: string; etiqueta: string; claves: string }[] = [
  { href: "/admin/cobranza/avisos", etiqueta: "Confirmar avisos de pago", claves: "comprobante transferencia pagar cobrar" },
  { href: "/admin/cobranza/reporte", etiqueta: "Reporte de cobranza por mes", claves: "cobrado pendiente excel" },
  { href: "/admin/cobranza/unidades", etiqueta: "Unidades y cuotas", claves: "casas cuota mensual propietario" },
  { href: "/admin/cobranza/bloqueadas", etiqueta: "Unidades bloqueadas", claves: "convenio restricción adeudo morosos" },
  { href: "/admin/cobranza/convenios", etiqueta: "Convenios de pago", claves: "autorizar plazos parcialidades adeudo capturar" },
  { href: "/admin/cobranza/anual", etiqueta: "Pago anual con descuento", claves: "anualidad año completo pronto pago adelantado" },
  { href: "/admin/cobranza/automatizada", etiqueta: "Recordatorios y recargos", claves: "automático cobrar interés" },
  { href: "/admin/finanzas/conciliacion", etiqueta: "Conciliar movimientos del banco", claves: "conciliación depósitos retiros" },
  { href: "/admin/finanzas/cuentas", etiqueta: "Cuentas del banco y CLABE", claves: "saldo pagar transferencia" },
  { href: "/admin/usuarios", etiqueta: "Usuarios y accesos", claves: "revocar invitar comité permisos cuentas" },
];

/**
 * Paleta de comandos del administrador (TGE UI): Ctrl + K, o el botón «Buscar» de la barra superior,
 * para ir a cualquier sección sin recorrer el menú. Ofrece las mismas secciones que el menú,
 * sin las de módulos apagados en este condominio.
 */
export function Buscador({ apagados, varios }: { apagados: string[]; varios?: boolean }) {
  const router = useRouter();
  const ir = (href: string) => () => router.push(href);
  const comandos: Comando[] = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return (!m || !apagados.includes(m)) && enMenu(i.href, apagados);
  }).map((i) => ({ id: i.href, etiqueta: i.etiqueta, grupo: i.grupo, claves: CLAVES[i.href], accion: ir(i.href) }));
  for (const d of DENTRO) {
    const m = moduloDeRuta(d.href);
    if (!m || !apagados.includes(m)) comandos.push({ id: d.href, etiqueta: d.etiqueta, claves: d.claves, accion: ir(d.href) });
  }
  comandos.push({ id: "/admin/notificaciones", etiqueta: "Notificaciones", grupo: "General", accion: ir("/admin/notificaciones") });
  if (varios) comandos.push({ id: "/admin/consolidado", etiqueta: "Mis condominios", grupo: "General", accion: ir("/admin/consolidado") });
  return <CommandPalette comandos={comandos} boton ejemplo="Buscar: pagar, invitar, morosos…" />;
}
