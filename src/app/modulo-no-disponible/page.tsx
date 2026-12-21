import Link from "next/link";
import { etiquetaModulo } from "@/lib/modulos";

export const metadata = { title: "Módulo no disponible" };

export default async function ModuloNoDisponible({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl">Módulo no disponible</h1>
      <p>
        {m ? <strong>{etiquetaModulo(m)}</strong> : "Este módulo"} no está activo en tu condominio. Si lo necesitas, pide a la administración que lo solicite.
      </p>
      <Link href="/panel" className="flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
        Volver al inicio
      </Link>
    </main>
  );
}
