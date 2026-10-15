"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, QrCode, TriangleAlert, Megaphone, User } from "lucide-react";

const ITEMS = [
  { href: "/residente", etiqueta: "Inicio", icono: House },
  { href: "/residente/visitas", etiqueta: "Visitas", icono: QrCode },
  { href: "/residente/reportar", etiqueta: "Reportar", icono: TriangleAlert },
  { href: "/residente/comunidad", etiqueta: "Comunidad", icono: Megaphone },
  { href: "/residente/perfil", etiqueta: "Cuenta", icono: User },
];

export function NavInferior() {
  const ruta = usePathname();
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-[420px] -translate-x-1/2 grid-cols-5 border-t-2 border-navy bg-surface"
    >
      {ITEMS.map(({ href, etiqueta, icono: Icono }) => {
        const activo = href === "/residente" ? ruta === href : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={activo ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
              activo ? "bg-green text-[#132c4b]" : ""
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
