"use client";

import { EnlaceMenu as Link } from "../enlace-menu";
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

/** Pantallas secundarias: marcan como activa la pestaña desde la que se llega a ellas. */
const MADRE: [string, string][] = [
  ["/residente/asambleas", "/residente/comunidad"],
  ["/residente/documentos", "/residente/comunidad"],
  ["/residente/mercado", "/residente/comunidad"],
  ["/residente/cuestionario", "/residente/comunidad"],
  ["/residente/aviso", "/residente/perfil"],
  ["/residente/estados-bancarios", "/residente/perfil"],
  ["/residente/recibo", "/residente/perfil"],
  ["/residente/convenio", "/residente/perfil"],
  ["/residente/comite", "/residente"],
  ["/residente/interfon", "/residente"],
  ["/residente/app", "/residente"],
];

export function NavInferior({ apagados = [] }: { apagados?: string[] }) {
  const ruta = usePathname();
  const items = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return !m || !apagados.includes(m);
  });
  const indiceActivo = items.findIndex((i) => (i.href === "/residente" ? ruta === i.href : ruta.startsWith(i.href)));
  // El gesto de deslizar solo aplica en las pestañas mismas, no en sus pantallas secundarias.
  useDeslizarPestanas(items.map((i) => i.href), indiceActivo);
  const madre = indiceActivo < 0 ? MADRE.find(([prefijo]) => ruta.startsWith(prefijo))?.[1] : undefined;
  return (
    <nav
      aria-label="Navegación principal"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, viewTransitionName: "barra-inferior" }}
      className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-[420px] -translate-x-1/2 border-t border-borde-barra bg-barra text-sobre-barra shadow-[0_-4px_16px_rgb(19_44_75/0.10)] pb-[env(safe-area-inset-bottom)]"
    >
      {items.map(({ href, etiqueta, icono: Icono }, i) => {
        const activo = madre ? href === madre : href === "/residente" ? ruta === href : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            transitionTypes={tipoPestana(i, indiceActivo)}
            aria-current={activo ? (madre ? "true" : "page") : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 touch-manipulation text-xs focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue ${
              activo ? "bg-green font-extrabold text-tinta-fija" : "font-semibold active:bg-track"
            }`}
          >
            <Icono size={20} />
            {etiqueta}
            {/* La pestaña activa no depende solo del color: lleva una barra y letra más gruesa. */}
            <span aria-hidden className={`h-1 w-8 rounded-full ${activo ? "bg-tinta-fija" : "bg-transparent"}`} />
          </Link>
        );
      })}
    </nav>
  );
}
