import { contextoRol } from "@/lib/contexto";
import { NavInferior } from "./nav";

export default async function ResidenteLayout({ children }: { children: React.ReactNode }) {
  const { condominio, unidad } = await contextoRol(["residente"]);
  return (
    <div className="mx-auto min-h-screen w-full max-w-[420px] bg-bg pb-24">
      <header className="border-b-2 border-navy bg-navy px-4 py-3 pr-16 text-surface">
        <p className="text-xs font-semibold opacity-80">TGE Comunidad</p>
        <p className="font-extrabold">
          {condominio.nombre}
          {unidad ? ` · ${unidad}` : ""}
        </p>
      </header>
      <div className="space-y-4 p-4">{children}</div>
      <NavInferior />
    </div>
  );
}
