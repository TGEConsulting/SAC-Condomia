"use client";

import { EnlaceMenu as Link } from "../enlace-menu";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, ChevronDown, Settings } from "lucide-react";
import { Salir } from "@/app/salir";
import { PARA as HUELLA_PARA } from "@/lib/huella";
import { ITEMS } from "./menu";
import { LogoCondominio } from "../navidad";
import { Buscador } from "./buscador";

interface Props {
  condominio: string;
  logo?: string | null;
  navidad?: boolean;
  nombre: string;
  sinLeer: number;
  esSuperadmin: boolean;
  presidente?: boolean;
  apagados: string[];
  /** Administra más de un condominio: el buscador ofrece «Mis condominios». */
  varios?: boolean;
}

/** Barra superior fija del administrador en computadora: condominio, sección actual, accesos rápidos, avisos y cuenta. */
export function BarraSuperior({ condominio, logo, navidad, nombre, sinLeer, esSuperadmin, presidente, apagados, varios }: Props) {
  const ruta = usePathname();
  // El menú de la cuenta se cierra al tocar fuera de él o con la tecla Escape.
  const cuenta = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      const d = cuenta.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && cuenta.current?.open) cuenta.current.open = false;
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, []);
  // Sección actual: el elemento del menú cuya dirección coincide con la ruta (el más específico).
  const actual = ITEMS.filter((i) => (i.href === "/admin" ? ruta === i.href : ruta.startsWith(i.href))).sort((a, b) => b.href.length - a.href.length)[0];
  const Icono = actual?.icono;
  const iniciales =
    nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "A";
  const hayPrograma = !apagados.includes("servicios");
  const icono = "relative grid size-11 touch-manipulation place-items-center rounded-full text-mute hover:bg-track active:bg-track";

  return (
    <header style={{ viewTransitionName: "cabecera" }} className="fixed inset-x-0 top-0 z-40 flex h-[calc(74px+env(safe-area-inset-top))] items-center gap-2 border-b-2 border-orange bg-barra text-sobre-barra pt-[env(safe-area-inset-top)] pl-[calc(0.75rem+env(safe-area-inset-left))] pr-16 md:h-[calc(4rem+env(safe-area-inset-top))] md:gap-3 md:pl-5 md:pr-20">
      <div className="flex min-w-0 items-center gap-3">
        <LogoCondominio url={logo} navidad={!!navidad} className="max-h-9 max-w-[90px] object-contain" claseArbol="h-10 w-10 shrink-0" />
        <p className="line-clamp-2 text-sm font-extrabold leading-tight [overflow-wrap:anywhere] md:truncate md:text-base">{condominio}</p>
      </div>
      <span aria-hidden className="hidden h-6 w-px bg-line lg:block" />
      <Link href="/admin/configuracion" aria-label="Configuración" className={`${icono} hidden md:grid`}>
        <Settings size={20} />
      </Link>
      {actual && Icono && (
        <span className="hidden min-h-9 items-center gap-2 whitespace-nowrap rounded-full bg-blue-soft px-3 text-sm font-bold text-blue lg:inline-flex" aria-current="page">
          <Icono size={16} /> {actual.etiqueta}
        </span>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
        <Buscador apagados={apagados} varios={varios} />
        {hayPrograma && (
          <Link href="/admin/servicios" aria-label="Programa" className={`${icono} hidden md:grid`}>
            <CalendarDays size={20} />
          </Link>
        )}
        <Link href="/admin/notificaciones" aria-label={`Notificaciones${sinLeer ? `, ${sinLeer} sin leer` : ""}`} className={icono}>
          <Bell size={20} />
          {sinLeer > 0 && <span className="absolute right-1 top-1 size-2.5 rounded-full bg-red" />}
        </Link>
        <span aria-hidden className="hidden h-6 w-px bg-line md:block" />
        <details ref={cuenta} className="relative">
          <summary aria-label={`Cuenta de ${nombre || (presidente ? "Presidente" : "Administrador")}`} className="flex min-h-11 cursor-pointer touch-manipulation list-none items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-track active:bg-track [&::-webkit-details-marker]:hidden">
            <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">{iniciales}</span>
            <span className="hidden text-left leading-tight lg:block">
              <span className="block max-w-40 truncate text-sm font-extrabold">{nombre || (presidente ? "Presidente" : "Administrador")}</span>
              <span className="block text-xs text-mute">{presidente ? "Presidente" : "Administrador"}</span>
            </span>
            <ChevronDown size={14} className="hidden lg:block" />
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
              <button className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold hover:bg-track">Cerrar sesión</button>
            </Salir>
          </div>
        </details>
      </div>
    </header>
  );
}
