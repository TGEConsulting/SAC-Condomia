import { ahoraMs } from "@/lib/fechas";
import { contextoRol } from "@/lib/contexto";
import { EnlaceMenu as Link } from "../enlace-menu";
import { Bell } from "lucide-react";
import { NavInferior } from "./nav";
import { FondoTemporada } from "../fondo-temporada";
import { MarcaSAC } from "../marca";
import { PopupInicioSesion } from "./popup-aviso";
import { AvisosVisita } from "./avisos-visita";
import { LlamadaEntrante } from "./interfon/llamada-entrante";
import { vozActiva } from "@/lib/voz";
import { AvisoApp } from "../aviso-app";
import { AvisoDescarga } from "./app/aviso-descarga";
import { descargaAndroid } from "@/lib/app-android";
import { AvisoPrivacidad } from "../aviso-privacidad";
import { CLAVES_MODULOS, moduloActivo } from "@/lib/modulos";
import { LogoCondominio } from "../navidad";
import { logoNavideno } from "@/lib/temporada";
import { Uso } from "../uso";

export default async function ResidenteLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio, condominioId, unidad } =await contextoRol(["residente"]);
  const [{ count }, descarga] = await Promise.all([
    supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("leida_en", null),
    descargaAndroid(supabase, user.id, condominio.modulos),
  ]);
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[420px] overflow-x-clip bg-bg pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <FondoTemporada />
      <Uso grupo="residentes" condominioId={condominioId} modulos={condominio.modulos} />
      <header style={{ viewTransitionName: "cabecera" }} className="sticky top-0 z-30 rounded-b-2xl border-b border-borde-barra bg-barra shadow-[0_2px_10px_rgb(19_44_75/0.08)] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-[4.5rem] text-sobre-barra">
        <div className="flex items-center gap-3">
          <Link href="/residente/notificaciones" aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`} className="relative order-last ml-auto flex size-11 shrink-0 items-center justify-center">
            <Bell size={22} />
            {!!count && <span className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-orange px-1 text-xs font-extrabold text-tinta-fija">{count > 9 ? "9+" : count}</span>}
          </Link>
          <LogoCondominio url={condominio.logo_url} navidad={logoNavideno(condominio.nombre)} className="h-10 w-10 shrink-0 rounded bg-white object-contain p-0.5" claseArbol="h-11 w-11 shrink-0 rounded-xl ring-1 ring-borde-barra" />
          <MarcaSAC ancho={30} fondo />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold opacity-80">SAC Condomia</p>
            <p className="line-clamp-2 font-extrabold leading-tight [overflow-wrap:anywhere]">
              {condominio.nombre}
              {unidad ? ` · ${unidad}` : ""}
            </p>
          </div>
        </div>
      </header>
      <PopupInicioSesion supabase={supabase} user={user} condominioId={condominioId} unidad={unidad} />
      {moduloActivo(condominio.modulos, "visitas") && <AvisosVisita userId={user.id} condominioId={condominioId} />}
      {moduloActivo(condominio.modulos, "interfon") && unidad && <LlamadaEntrante condominioId={condominioId} unidad={unidad} ahoraServidor={ahoraMs()} voz={vozActiva(condominio.modulos)} />}
      <main className="space-y-4 p-4">
        <AvisoPrivacidad supabase={supabase} userId={user.id} />
        <AvisoDescarga descarga={unidad ? descarga : null}>
          <AvisoApp timbre={moduloActivo(condominio.modulos, "interfon") && !!unidad} />
        </AvisoDescarga>
        {children}
      </main>
      <NavInferior apagados={CLAVES_MODULOS.filter((k) => !moduloActivo(condominio.modulos, k))} />
    </div>
  );
}
