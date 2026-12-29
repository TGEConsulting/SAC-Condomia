import { Enlace as Link } from "@/app/enlace";
import { Bell } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MarcaSAC } from "./marca";
import { FondoTemporada } from "./fondo-temporada";
import { AvisoApp } from "./aviso-app";
import { AvisoDescarga } from "./residente/app/aviso-descarga";
import type { Descarga } from "@/lib/app-android";
import { AvisoPrivacidad } from "./aviso-privacidad";
import { NavRol, type ItemNav } from "./nav-rol";
import { LogoCondominio } from "./navidad";
import { logoNavideno } from "@/lib/temporada";

/** Estructura móvil común (encabezado con campana, contenido y barra inferior), igual a la del residente y la del vigilante. */
export async function ShellRol({ supabase, userId, rol, condominio, logoUrl, notificaciones, items, descarga = null, children }: { supabase: SupabaseClient; userId: string; rol: string; condominio: string; logoUrl?: string | null; notificaciones: string; items: ItemNav[]; descarga?: Descarga | null; children: React.ReactNode }) {
  const { count } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", userId).is("leida_en", null);
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[420px] overflow-x-clip bg-bg pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <FondoTemporada />
      <header style={{ viewTransitionName: "cabecera" }} className="sticky top-0 z-30 rounded-b-2xl border-b border-borde-barra bg-barra shadow-[0_2px_10px_rgb(19_44_75/0.08)] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-16 text-sobre-barra">
        <div className="flex items-center gap-3">
          <Link href={notificaciones} aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`} className="relative order-last ml-auto flex size-11 shrink-0 items-center justify-center">
            <Bell size={22} />
            {!!count && <span className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-orange px-1 text-xs font-extrabold text-tinta-fija">{count > 9 ? "9+" : count}</span>}
          </Link>
          <LogoCondominio url={logoUrl} navidad={logoNavideno(condominio)} className="h-10 w-10 shrink-0 rounded bg-white object-contain p-0.5" claseArbol="h-11 w-11 shrink-0 rounded-xl ring-1 ring-borde-barra" />
          <MarcaSAC ancho={30} fondo />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold opacity-80">SAC Condomia · {rol}</p>
            <p className="line-clamp-2 break-words font-extrabold leading-tight">{condominio}</p>
          </div>
        </div>
      </header>
      <main className="space-y-4 p-4">
        <AvisoPrivacidad supabase={supabase} userId={userId} />
        <AvisoDescarga descarga={descarga} para="otros">
          <AvisoApp />
        </AvisoDescarga>
        {children}
      </main>
      <NavRol items={items} />
    </div>
  );
}
