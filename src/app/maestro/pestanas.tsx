"use client";

import { useEffect, useRef } from "react";
import { EnlaceMenu as Link } from "../enlace-menu";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/maestro", etiqueta: "Condominios" },
  { href: "/maestro/soporte", etiqueta: "Soporte" },
  { href: "/maestro/inscripciones", etiqueta: "Inscripciones" },
  { href: "/maestro/pruebas", etiqueta: "Pruebas" },
  { href: "/maestro/demos", etiqueta: "Demostraciones" },
  { href: "/maestro/planes", etiqueta: "Planes" },
  { href: "/maestro/retencion", etiqueta: "Retención" },
  { href: "/maestro/privacidad", etiqueta: "Privacidad" },
  { href: "/maestro/respaldos", etiqueta: "Respaldos" },
];

/** Pestañas del panel maestro, con la sección actual marcada. En celular forman una tira y la actual queda a la vista. */
export function PestanasMaestro() {
  const ruta = usePathname();
  const actual = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = actual.current;
    const tira = el?.parentElement;
    // Solo se mueve la tira (no la página) y solo cuando de verdad se desplaza de lado.
    if (el && tira && tira.scrollWidth > tira.clientWidth) tira.scrollLeft = el.offsetLeft - tira.offsetLeft - (tira.clientWidth - el.offsetWidth) / 2;
  }, [ruta]);
  return (
    <>
      {TABS.map((t) => {
        // «Condominios» también cubre el detalle de un condominio.
        const activo = t.href === "/maestro" ? ruta === "/maestro" || ruta.startsWith("/maestro/condominios") : ruta.startsWith(t.href);
        return (
          <Link
            key={t.href}
            ref={activo ? actual : undefined}
            href={t.href}
            aria-current={activo ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 touch-manipulation items-center whitespace-nowrap border-2 border-navy px-4 font-extrabold ${activo ? "bg-green text-tinta-fija" : "bg-surface"}`}
          >
            {t.etiqueta}
          </Link>
        );
      })}
    </>
  );
}
