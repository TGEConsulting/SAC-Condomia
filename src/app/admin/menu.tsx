"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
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
  Menu as IconoMenu,
} from "lucide-react";

export const ITEMS = [
  { href: "/admin", etiqueta: "Resumen", icono: LayoutDashboard },
  { href: "/admin/visitas", etiqueta: "Visitas", icono: QrCode },
  { href: "/admin/tags", etiqueta: "Tags de acceso", icono: Nfc },
  { href: "/admin/paqueteria", etiqueta: "Paquetería", icono: Package },
  { href: "/admin/incidencias", etiqueta: "Incidencias", icono: TriangleAlert },
  { href: "/admin/rondas", etiqueta: "Rondas", icono: Flag },
  { href: "/admin/comunicados", etiqueta: "Comunicados", icono: Megaphone },
  { href: "/admin/servicios", etiqueta: "Programa", icono: CalendarDays },
  { href: "/admin/reservaciones", etiqueta: "Reservaciones", icono: Calendar },
  { href: "/admin/cobranza", etiqueta: "Cobranza", icono: CreditCard },
  { href: "/admin/directorio", etiqueta: "Directorio", icono: Building2 },
  { href: "/admin/gastos", etiqueta: "Gastos", icono: Wallet },
  { href: "/admin/finanzas", etiqueta: "Finanzas", icono: ChartColumn },
  { href: "/admin/proveedores", etiqueta: "Proveedores", icono: HardHat },
  { href: "/admin/mantenimiento", etiqueta: "Mantenimiento", icono: Wrench },
  { href: "/admin/asambleas", etiqueta: "Asambleas", icono: Gavel },
  { href: "/admin/encuestas", etiqueta: "Encuestas", icono: ListChecks },
  { href: "/admin/documentos", etiqueta: "Documentos", icono: FolderOpen },
  { href: "/admin/estados-bancarios", etiqueta: "Estados del banco", icono: Landmark },
  { href: "/admin/reportes", etiqueta: "Reporte mensual", icono: Mail },
  { href: "/admin/auditoria", etiqueta: "Bitácora", icono: History },
  { href: "/admin/configuracion", etiqueta: "Configuración", icono: Settings },
  { href: "/admin/soporte", etiqueta: "Soporte", icono: LifeBuoy },
];

import { MarcaSAC } from "../marca";
import { moduloDeRuta } from "@/lib/modulos";
import { LogoCondominio } from "../navidad";

/** Proveedores vive dentro de Gastos (un botón allí); solo queda en el menú si el condominio no tiene Gastos. */
export const enMenu = (href: string, apagados: string[]) => href !== "/admin/proveedores" || apagados.includes("gastos");
/** ¿La ruta pertenece a esta sección? Proveedores cuenta como parte de Gastos cuando no está en el menú. */
export const seccionActiva = (href: string, ruta: string, apagados: string[]) =>
  href === "/admin" ? ruta === href : ruta.startsWith(href) || (href === "/admin/gastos" && !enMenu("/admin/proveedores", apagados) && ruta.startsWith("/admin/proveedores"));

export function Menu({ condominio, logo, navidad, varios, apagados = [] }: { condominio: string; logo?: string | null; navidad?: boolean; varios?: boolean; apagados?: string[] }) {
  const visibles = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return (!m || !apagados.includes(m)) && enMenu(i.href, apagados);
  });
  const items = varios ? [{ href: "/admin/consolidado", etiqueta: "Mis condominios", icono: Layers }, ...visibles] : visibles;
  const [abierto, setAbierto] = useState(false);
  const ruta = usePathname();

  return (
    <aside className="hidden border-b-2 border-navy bg-surface md:block md:w-60 md:shrink-0 md:border-b-0 md:border-r-2">
      <div className="flex items-center justify-between p-4 pr-16 md:block md:pr-4">
        <div>
          <LogoCondominio url={logo} navidad={!!navidad} className="mb-2 max-h-14 max-w-[180px] object-contain" claseArbol="mb-2 h-14 w-14" />
          <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-orange-dark"><MarcaSAC ancho={20} />SAC Condomia</p>
          <p className="font-extrabold">{condominio}</p>
        </div>
        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          aria-expanded={abierto}
          className="flex min-h-11 items-center gap-2 border-2 border-navy px-3 font-extrabold md:hidden"
        >
          <IconoMenu size={18} /> Menú
        </button>
      </div>
      <nav aria-label="Menú de administración" className={`${abierto ? "block" : "hidden"} px-2 pb-4 md:block`}>
        {items.map(({ href, etiqueta, icono: Icono }) => {
          const activo = seccionActiva(href, ruta, apagados);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setAbierto(false)}
              aria-current={activo ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 px-3 font-semibold ${
                activo ? "bg-green text-[#132c4b]" : ""
              }`}
            >
              <Icono size={18} />
              {etiqueta}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
