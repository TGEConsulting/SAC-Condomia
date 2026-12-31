"use client";

import { EnlaceMenu as Link } from "../enlace-menu";
import { usePathname } from "next/navigation";
import {
  Activity,
  LayoutDashboard,
  QrCode,
  Nfc,
  Package,
  TriangleAlert,
  Megaphone,
  Calendar,
  CalendarDays,
  CreditCard,
  LifeBuoy,
  Flag,
  Building2,
  Wallet,
  Settings,
  History,
  Gavel,
  FolderOpen,
  Landmark,
  Wrench,
  Mail,
  HardHat,
  Layers,
  ChartColumn,
  ListChecks,
  Store,
  BellRing,
  PiggyBank,
} from "lucide-react";

/** Grupos del menú, según quién usa cada módulo en el día a día. */
export const GRUPOS = ["General", "Vigilancia", "Residentes", "Finanzas y contabilidad", "Administración"] as const;
export type Grupo = (typeof GRUPOS)[number];
/** Color de la franja del título de cada grupo (pares fondo/texto con contraste AA en claro y oscuro). */
const COLOR_GRUPO: Record<Grupo, string> = {
  General: "",
  Vigilancia: "bg-amber-soft text-amber",
  Residentes: "bg-blue-soft text-blue",
  "Finanzas y contabilidad": "bg-green-soft text-navy",
  Administración: "bg-track text-navy",
};

export const ITEMS: { href: string; etiqueta: string; icono: typeof LayoutDashboard; grupo: Grupo }[] = [
  { href: "/admin", etiqueta: "Resumen", icono: LayoutDashboard, grupo: "General" },
  { href: "/admin/visitas", etiqueta: "Visitas", icono: QrCode, grupo: "Vigilancia" },
  { href: "/admin/tags", etiqueta: "Tags de acceso", icono: Nfc, grupo: "Vigilancia" },
  { href: "/admin/paqueteria", etiqueta: "Entregas / Servicios", icono: Package, grupo: "Vigilancia" },
  { href: "/admin/interfon", etiqueta: "Interfón", icono: BellRing, grupo: "Vigilancia" },
  { href: "/admin/rondas", etiqueta: "Rondas", icono: Flag, grupo: "Vigilancia" },
  { href: "/admin/incidencias", etiqueta: "Incidencias", icono: TriangleAlert, grupo: "Vigilancia" },
  { href: "/admin/proveedores", etiqueta: "Proveedores", icono: HardHat, grupo: "Vigilancia" },
  { href: "/admin/comunicados", etiqueta: "Comunicados", icono: Megaphone, grupo: "Residentes" },
  { href: "/admin/reservaciones", etiqueta: "Reservaciones", icono: Calendar, grupo: "Residentes" },
  { href: "/admin/encuestas", etiqueta: "Encuestas", icono: ListChecks, grupo: "Residentes" },
  { href: "/admin/asambleas", etiqueta: "Asambleas y votaciones", icono: Gavel, grupo: "Residentes" },
  { href: "/admin/mercado", etiqueta: "Mercado vecinal", icono: Store, grupo: "Residentes" },
  { href: "/admin/cobranza", etiqueta: "Cobranza", icono: CreditCard, grupo: "Finanzas y contabilidad" },
  { href: "/admin/gastos", etiqueta: "Gastos", icono: Wallet, grupo: "Finanzas y contabilidad" },
  { href: "/admin/finanzas", etiqueta: "Finanzas", icono: ChartColumn, grupo: "Finanzas y contabilidad" },
  { href: "/admin/presupuesto", etiqueta: "Presupuesto", icono: PiggyBank, grupo: "Finanzas y contabilidad" },
  { href: "/admin/estados-bancarios", etiqueta: "Estados del banco", icono: Landmark, grupo: "Finanzas y contabilidad" },
  { href: "/admin/reportes", etiqueta: "Reporte mensual", icono: Mail, grupo: "Finanzas y contabilidad" },
  { href: "/admin/directorio", etiqueta: "Directorio", icono: Building2, grupo: "Administración" },
  { href: "/admin/servicios", etiqueta: "Programa", icono: CalendarDays, grupo: "Administración" },
  { href: "/admin/documentos", etiqueta: "Documentos", icono: FolderOpen, grupo: "Administración" },
  { href: "/admin/mantenimiento", etiqueta: "Mantenimiento", icono: Wrench, grupo: "Administración" },
  { href: "/admin/auditoria", etiqueta: "Bitácora", icono: History, grupo: "Administración" },
  // Solo le sale al Presidente (ver layout.tsx).
  { href: "/admin/uso", etiqueta: "Uso de la aplicación", icono: Activity, grupo: "Administración" },
  { href: "/admin/configuracion", etiqueta: "Configuración", icono: Settings, grupo: "Administración" },
  { href: "/admin/soporte", etiqueta: "Soporte", icono: LifeBuoy, grupo: "Administración" },
];

import { MarcaSAC } from "../marca";
import { moduloDeRuta } from "@/lib/modulos";

/** Proveedores vive dentro de Gastos (un botón allí); solo queda en el menú si el condominio no tiene Gastos. */
export const enMenu = (href: string, apagados: string[]) => href !== "/admin/proveedores" || apagados.includes("gastos");
/** ¿La ruta pertenece a esta sección? Proveedores cuenta como parte de Gastos cuando no está en el menú. */
export const seccionActiva = (href: string, ruta: string, apagados: string[]) =>
  href === "/admin" ? ruta === href : ruta.startsWith(href) || (href === "/admin/gastos" && !enMenu("/admin/proveedores", apagados) && ruta.startsWith("/admin/proveedores"));

export function Menu({ condominio, varios, apagados = [] }: { condominio: string; varios?: boolean; apagados?: string[] }) {
  const visibles = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return (!m || !apagados.includes(m)) && enMenu(i.href, apagados);
  });
  const items = varios ? [{ href: "/admin/consolidado", etiqueta: "Mis condominios", icono: Layers, grupo: "General" as Grupo }, ...visibles] : visibles;
  const ruta = usePathname();

  return (
    <aside className="hidden border-b-2 border-navy bg-surface md:sticky md:top-[calc(4rem+env(safe-area-inset-top))] md:block md:h-[calc(100dvh-4rem-env(safe-area-inset-top))] md:w-60 md:shrink-0 md:self-start md:overflow-y-auto md:overscroll-contain md:border-b-0 md:border-r-2">
      {/* En celular este menú no se muestra: la navegación va en la barra inferior. */}
      <div className="p-4">
        <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-orange-dark"><MarcaSAC ancho={20} />SAC Condomia</p>
        <p className="font-extrabold">{condominio}</p>
      </div>
      <nav aria-label="Menú de administración" className="px-2 pb-4">
        {GRUPOS.map((grupo) => {
          const delGrupo = items.filter((i) => i.grupo === grupo);
          if (!delGrupo.length) return null;
          return (
            <div key={grupo} role="group" aria-label={grupo} className="mt-3 first:mt-0">
              {grupo !== "General" && <p className={`mb-1 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide ${COLOR_GRUPO[grupo]}`}>{grupo}</p>}
              {delGrupo.map(({ href, etiqueta, icono: Icono }) => {
                const activo = seccionActiva(href, ruta, apagados);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={activo ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 px-3 font-semibold ${activo ? "bg-green text-tinta-fija" : ""}`}
                  >
                    <Icono size={18} className="shrink-0" />
                    {/* Los nombres largos ocupan dos renglones. */}
                    <span className="py-1 leading-tight">{etiqueta}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
