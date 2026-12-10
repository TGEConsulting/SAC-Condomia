import Link from "next/link";

/** Enlace de regreso de las pantallas de la caseta que no están en la barra inferior. */
export function Regreso({ href = "/vigilante", children = "Inicio" }: { href?: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 touch-manipulation items-center text-sm font-semibold underline">
      ← {children}
    </Link>
  );
}
