import Link from "next/link";

/** Enlace «←» para volver a la pestaña madre desde una pantalla secundaria (la app instalada no tiene botón atrás). */
export function Regreso({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 touch-manipulation items-center text-sm font-semibold underline">
      ← {children}
    </Link>
  );
}
