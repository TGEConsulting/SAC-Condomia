"use client";

import { EnlaceMenu as Link } from "./enlace-menu";
import { usePathname } from "next/navigation";
import { tipoPestana, useDeslizarPestanas } from "./deslizar";
import { ChartColumn, ClipboardList, Flag, Hammer, History, House, Megaphone, QrCode, TriangleAlert, User, Users, BellRing } from "lucide-react";

const ICONOS = { inicio: House, finanzas: ChartColumn, comunidad: Megaphone, bitacora: History, cuenta: User, ordenes: ClipboardList, historial: Hammer, qr: QrCode, visitas: Users, ronda: Flag, interfon: BellRing, incidencias: TriangleAlert };
export type IconoNav = keyof typeof ICONOS;
export type ItemNav = { href: string; etiqueta: string; icono: IconoNav };

/** Barra inferior de la aplicación móvil para un rol (comité, proveedor…). La primera opción es el inicio del rol. */
export function NavRol({ items }: { items: ItemNav[] }) {
  const ruta = usePathname();
  const indiceActivo = items.findIndex((x, i) => (i === 0 ? ruta === x.href : ruta.startsWith(x.href)));
  useDeslizarPestanas(items.map((x) => x.href), indiceActivo);
  return (
    <nav
      aria-label="Navegación principal"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, viewTransitionName: "barra-inferior" }}
      className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-[420px] -translate-x-1/2 border-t border-borde-barra bg-barra text-sobre-barra shadow-[0_-4px_16px_rgb(19_44_75/0.10)] pb-[env(safe-area-inset-bottom)]"
    >
      {items.map(({ href, etiqueta, icono }, i) => {
        const Icono = ICONOS[icono];
        const activo = i === 0 ? ruta === href : ruta.startsWith(href);
        return (
          <Link key={href} href={href} transitionTypes={tipoPestana(i, indiceActivo)} aria-current={activo ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 touch-manipulation text-xs focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue ${activo ? "bg-green font-extrabold text-tinta-fija" : "font-semibold active:bg-track"}`}>
            <Icono size={20} />
            {etiqueta}
            {/* La pestaña activa no se distingue solo por el color: lleva una barra debajo. */}
            <span aria-hidden className={`h-1 w-8 rounded-full ${activo ? "bg-tinta-fija" : "bg-transparent"}`} />
          </Link>
        );
      })}
    </nav>
  );
}
