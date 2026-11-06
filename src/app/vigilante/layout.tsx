import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { MarcaSAC } from "../marca";
import { AvisoApp } from "../aviso-app";

export default async function VigilanteLayout({ children }: { children: React.ReactNode }) {
  const { condominio } = await contextoRol(["vigilante"]);
  return (
    <div className="mx-auto min-h-screen w-full max-w-[420px] bg-bg">
      <header className="flex items-center justify-between rounded-b-2xl border-b-2 border-navy bg-navy px-4 py-3 pr-16 text-surface">
        <div className="flex items-center gap-3">
          <MarcaSAC ancho={30} fondo />
          <div>
            <p className="text-xs font-semibold opacity-80">SAC Condomia · Vigilancia</p>
            <p className="font-extrabold">{condominio.nombre}</p>
          </div>
        </div>
        <Link href="/vigilante" className="min-h-11 content-center px-2 text-sm font-semibold underline">
          Inicio
        </Link>
      </header>
      <div className="space-y-4 p-4">
        <AvisoApp />
        {children}
      </div>
    </div>
  );
}
