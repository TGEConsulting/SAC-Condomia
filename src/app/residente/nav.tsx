"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, QrCode, Megaphone, User, CalendarDays } from "lucide-react";
import { moduloDeRuta } from "@/lib/modulos";
import { tipoPestana, useDeslizarPestanas } from "../deslizar";

const ITEMS = [
  { href: "/residente", etiqueta: "Inicio", icono: House },
  { href: "/residente/visitas", etiqueta: "Visitas", icono: QrCode },
  { href: "/residente/servicios", etiqueta: "Programa", icono: CalendarDays },
  { href: "/residente/comunidad", etiqueta: "Comunidad", icono: Megaphone },
  { href: "/residente/perfil", etiqueta: "Cuenta", icono: User },
];

export function NavInferior({ apagados = [] }: { apagados?: string[] }) {
  const ruta = usePathname();
  const items = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return !m || !apagados.includes(m);
  });
  const indiceActivo = items.findIndex((i) => (i.href === "/residente" ? ruta === i.href : ruta.startsWith(i.href)));
  useDeslizarPestanas(items.map((i) => i.href), indiceActivo);
  return (
    <nav
      aria-label="Navegación principal"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, viewTransitionName: "barra-inferior" }}
      className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-[420px] -translate-x-1/2 border-t-2 border-navy bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      {items.map(({ href, etiqueta, icono: Icono }, i) => {
        const activo = href === "/residente" ? ruta === href : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            transitionTypes={tipoPestana(i, indiceActivo)}
            aria-current={activo ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 touch-manipulation text-xs font-semibold focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue ${
              activo ? "bg-green text-[#132c4b]" : "active:bg-track"
            }`}
          >
            <Icono size={20} />
            {etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
