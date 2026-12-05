import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { cerrarSesion } from "../acciones";
import { MarcaSAC } from "../marca";
import { LogoCondominio } from "../navidad";
import { logoNavideno } from "@/lib/temporada";

export default async function ContadorLayout({ children }: { children: React.ReactNode }) {
  const { condominio } = await contextoRol(["contador"]);
  return (
    <div className="suave mx-auto min-h-screen w-full max-w-[1360px] space-y-5 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 pr-14">
        <div className="flex items-center gap-3">
          <LogoCondominio url={condominio.logo_url} navidad={logoNavideno(condominio.nombre)} className="max-h-12 max-w-[160px] object-contain" claseArbol="h-12 w-12 shrink-0" />
          <MarcaSAC ancho={32} />
          <div>
            <p className="text-xs font-semibold text-orange-dark">SAC Condomia · Contador (solo lectura)</p>
            <p className="font-extrabold">{condominio.nombre}</p>
          </div>
        </div>
        <nav className="flex flex-wrap items-center gap-2" aria-label="Contador">
          <Link href="/contador/finanzas" className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 font-semibold">
            Finanzas
          </Link>
          <Link href="/contador/gastos" className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 font-semibold">
            Gastos
          </Link>
          <Link href="/contador/programa" className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 font-semibold">
            Programa
          </Link>
          <Link href="/contador/auditoria" className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 font-semibold">
            Bitácora
          </Link>
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center px-3 font-semibold underline">
            Cambiar condominio
          </Link>
          <form action={cerrarSesion}>
            <button className="min-h-11 px-3 font-semibold underline">Cerrar sesión</button>
          </form>
        </nav>
      </header>
      {children}
    </div>
  );
}
