import Link from "next/link";
import { Bell } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { MarcaSAC } from "../marca";
import { AvisoApp } from "../aviso-app";

export default async function VigilanteLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio } = await contextoRol(["vigilante"]);
  const { count } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("leida_en", null);
  return (
    <div className="mx-auto min-h-screen w-full max-w-[420px] bg-bg">
      <header className="sticky top-0 z-30 flex items-center justify-between rounded-b-2xl border-b-2 border-navy bg-navy px-4 py-3 pr-16 text-surface">
        <div className="flex items-center gap-3">
          <MarcaSAC ancho={30} fondo />
          <div>
            <p className="text-xs font-semibold opacity-80">SAC Condomia · Vigilancia</p>
            <p className="font-extrabold">{condominio.nombre}</p>
          </div>
        </div>
        <div className="flex items-center">
          <Link href="/vigilante/notificaciones" aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`} className="relative flex size-11 shrink-0 items-center justify-center">
            <Bell size={22} />
            {!!count && <span className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-orange px-1 text-xs font-extrabold text-[#132c4b]">{count > 9 ? "9+" : count}</span>}
          </Link>
          <Link href="/vigilante" className="min-h-11 content-center px-2 text-sm font-semibold underline">
            Inicio
          </Link>
        </div>
      </header>
      <div className="space-y-4 p-4">
        <AvisoApp />
        {children}
      </div>
    </div>
  );
}
