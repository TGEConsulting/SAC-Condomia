"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/maestro", etiqueta: "Condominios" },
  { href: "/maestro/soporte", etiqueta: "Soporte" },
  { href: "/maestro/inscripciones", etiqueta: "Inscripciones" },
  { href: "/maestro/demos", etiqueta: "Demostraciones" },
  { href: "/maestro/planes", etiqueta: "Planes" },
  { href: "/maestro/retencion", etiqueta: "Retención" },
  { href: "/maestro/respaldos", etiqueta: "Respaldos" },
];

/** Pestañas del panel maestro, con la sección actual marcada. */
export function PestanasMaestro() {
  const ruta = usePathname();
  return (
    <>
      {TABS.map((t) => {
        // «Condominios» también cubre el detalle de un condominio.
        const activo = t.href === "/maestro" ? ruta === "/maestro" || ruta.startsWith("/maestro/condominios") : ruta.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={activo ? "page" : undefined}
            className={`inline-flex min-h-11 items-center border-2 border-navy px-4 font-extrabold ${activo ? "bg-green text-[#132c4b]" : "bg-surface"}`}
          >
            {t.etiqueta}
          </Link>
        );
      })}
    </>
  );
}
