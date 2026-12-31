"use client";

import { useEffect, useRef } from "react";
import { EnlaceMenu as Link } from "../enlace-menu";
import { usePathname } from "next/navigation";
import { CalendarDays, ChartColumn, ChevronDown, CreditCard, Wallet } from "lucide-react";
import { Salir } from "@/app/salir";
import { PARA as HUELLA_PARA } from "@/lib/huella";
import { BotonEnvio } from "../admin/componentes";
import { LogoCondominio } from "../navidad";
import { tipoPestana, useDeslizarPestanas } from "../deslizar";

const ITEMS = [
  { href: "/contador/finanzas", etiqueta: "Finanzas", icono: ChartColumn },
  { href: "/contador/cobranza", etiqueta: "Cobranza", icono: CreditCard },
  { href: "/contador/gastos", etiqueta: "Gastos", icono: Wallet },
  { href: "/contador/programa", etiqueta: "Programa", icono: CalendarDays },
];

interface Props {
  condominio: string;
  logo?: string | null;
  navidad?: boolean;
  nombre: string;
  esSuperadmin: boolean;
}

/** Barra superior fija del contador, con el mismo diseño que la del administrador: condominio, secciones y cuenta. */
export function BarraContador({ condominio, logo, navidad, nombre, esSuperadmin }: Props) {
  const ruta = usePathname();
  const indiceActivo = ITEMS.findIndex((i) => ruta.startsWith(i.href));
  // En teléfono, deslizar con el dedo pasa de una sección a otra.
  useDeslizarPestanas(ITEMS.map((i) => i.href), indiceActivo, true);
  // El menú de la cuenta se cierra al tocar fuera de él o con Escape.
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, []);
  const iniciales =
    nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "C";

  return (
    <>
      <header style={{ viewTransitionName: "cabecera" }} className="fixed inset-x-0 top-0 z-40 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-2 border-b-2 border-orange bg-barra text-sobre-barra pt-[env(safe-area-inset-top)] pl-[calc(0.75rem+env(safe-area-inset-left))] pr-16 md:gap-3 md:pl-5 md:pr-20">
        <div className="flex min-w-0 items-center gap-3">
          <LogoCondominio url={logo} navidad={!!navidad} className="max-h-9 max-w-[90px] shrink-0 object-contain" claseArbol="h-10 w-10 shrink-0" />
          <p className="truncate font-extrabold md:max-lg:hidden">{condominio}</p>
        </div>
        <span aria-hidden className="hidden h-6 w-px bg-line md:block" />
        <nav aria-label="Secciones del contador" className="hidden shrink-0 items-center gap-2 md:flex">
          {ITEMS.map(({ href, etiqueta, icono: Icono }) => {
            const activo = ruta.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={activo ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue ${activo ? "bg-blue-soft text-blue" : "text-mute hover:bg-track"}`}
              >
                <Icono size={16} aria-hidden /> {etiqueta}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
          <details ref={menu} className="relative">
            <summary
              aria-label={`Cuenta de ${nombre || "Contador"}`}
              className="flex min-h-11 cursor-pointer touch-manipulation list-none items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-track focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue active:bg-track [&::-webkit-details-marker]:hidden"
            >
              <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">{iniciales}</span>
              <span className="hidden text-left leading-tight lg:block">
                <span className="block max-w-40 truncate text-sm font-extrabold">{nombre || "Contador"}</span>
                <span className="block text-xs text-mute">Contador · solo lectura</span>
              </span>
              <ChevronDown size={14} className="hidden lg:block" aria-hidden />
            </summary>
            <div className="absolute right-0 top-12 w-56 space-y-1 rounded-xl border border-navy bg-surface p-2 shadow-lg">
              {esSuperadmin && (
                <Link href="/maestro" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-track">
                  Panel maestro
                </Link>
              )}
              {(HUELLA_PARA === "todos" || esSuperadmin) && (
                <Link href="/huella" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-track">
                  Entrar con huella
                </Link>
              )}
              <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-track">
                Cambiar de rol o condominio
              </Link>
              <Salir>
                <BotonEnvio className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold hover:bg-track" pendiente="Cerrando…">
                  Cerrar sesión
                </BotonEnvio>
              </Salir>
            </div>
          </details>
        </div>
      </header>

      {/* En teléfono las secciones van en una barra inferior, como en los demás roles. */}
      <nav aria-label="Secciones del contador" style={{ viewTransitionName: "barra-inferior" }} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 overflow-hidden rounded-t-2xl border-t border-borde-barra bg-barra text-sobre-barra pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(19_44_75/0.12)] md:hidden">
        {ITEMS.map(({ href, etiqueta, icono: Icono }, i) => {
          const activo = ruta.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              transitionTypes={tipoPestana(i, indiceActivo)}
              aria-current={activo ? "page" : undefined}
              className={`flex min-h-14 touch-manipulation flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue ${activo ? "bg-green text-tinta-fija" : "active:bg-track"}`}
            >
              <Icono size={20} aria-hidden />
              {etiqueta}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
