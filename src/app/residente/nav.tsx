"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { House, QrCode, Megaphone, User, CalendarDays } from "lucide-react";
import { moduloDeRuta } from "@/lib/modulos";

const ITEMS = [
  { href: "/residente", etiqueta: "Inicio", icono: House },
  { href: "/residente/visitas", etiqueta: "Visitas", icono: QrCode },
  { href: "/residente/servicios", etiqueta: "Programa", icono: CalendarDays },
  { href: "/residente/comunidad", etiqueta: "Comunidad", icono: Megaphone },
  { href: "/residente/perfil", etiqueta: "Cuenta", icono: User },
];

export function NavInferior({ apagados = [] }: { apagados?: string[] }) {
  const ruta = usePathname();
  const router = useRouter();
  const items = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return !m || !apagados.includes(m);
  });
  const indiceActivo = items.findIndex((i) => (i.href === "/residente" ? ruta === i.href : ruta.startsWith(i.href)));
  const hrefs = items.map((i) => i.href).join("|");

  // Deslizar a la izquierda abre la siguiente pestaña de la barra; a la derecha, la anterior.
  useEffect(() => {
    if (indiceActivo < 0) return;
    const lista = hrefs.split("|");
    let x0 = 0;
    let y0 = 0;
    let valido = false;
    const inicio = (e: TouchEvent) => {
      const t = e.target as HTMLElement | null;
      valido = e.touches.length === 1 && !t?.closest("input, textarea, select, canvas, [role=dialog], [data-no-swipe]") && !document.querySelector("[role=dialog]");
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    };
    const fin = (e: TouchEvent) => {
      if (!valido) return;
      valido = false;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      const destino = lista[indiceActivo + (dx < 0 ? 1 : -1)];
      // El tipo de transición indica hacia dónde se desliza la pantalla (ver globals.css).
      if (destino) router.push(destino, { transitionTypes: [dx < 0 ? "pestana-siguiente" : "pestana-anterior"] });
    };
    document.addEventListener("touchstart", inicio, { passive: true });
    document.addEventListener("touchend", fin, { passive: true });
    return () => {
      document.removeEventListener("touchstart", inicio);
      document.removeEventListener("touchend", fin);
    };
  }, [indiceActivo, hrefs, router]);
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
            transitionTypes={indiceActivo < 0 || i === indiceActivo ? undefined : [i > indiceActivo ? "pestana-siguiente" : "pestana-anterior"]}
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
