import { EnlaceMenu as Link } from "../enlace-menu";
import { Bell } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { MarcaSAC } from "../marca";
import { FondoTemporada } from "../fondo-temporada";
import { AvisoApp } from "../aviso-app";
import { AvisoDescarga } from "../residente/app/aviso-descarga";
import { descargaAndroid } from "@/lib/app-android";
import { AvisoPrivacidad } from "../aviso-privacidad";
import { NavRol, type ItemNav } from "../nav-rol";
import { moduloActivo } from "@/lib/modulos";
import { Uso } from "../uso";
import { ahoraMs } from "@/lib/fechas";
import { vozActiva } from "@/lib/voz";
import { CasaLlama } from "./interfon/casa-llama";

export default async function VigilanteLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio, condominioId } = await contextoRol(["vigilante"]);
  const { count } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("leida_en", null);
  const descarga = await descargaAndroid(supabase, user.id, condominio.modulos, "vigilante");
  const conVisitas = moduloActivo(condominio.modulos, "visitas");
  const items: ItemNav[] = [
    { href: "/vigilante", etiqueta: "Inicio", icono: "inicio" },
    ...(conVisitas ? ([{ href: "/vigilante/visitas", etiqueta: "Visitas", icono: "visitas" }] satisfies ItemNav[]) : []),
    // Interfón (llamadas y mensajes de las casas) en lugar de Ronda; la ronda sigue en los accesos del Inicio.
    ...(moduloActivo(condominio.modulos, "interfon")
      ? ([{ href: "/vigilante/interfon", etiqueta: "Interfón", icono: "interfon" }] satisfies ItemNav[])
      : moduloActivo(condominio.modulos, "rondas")
        ? ([{ href: "/vigilante/ronda", etiqueta: "Ronda", icono: "ronda" }] satisfies ItemNav[])
        : []),
    ...(moduloActivo(condominio.modulos, "incidencias") ? ([{ href: "/vigilante/incidencias", etiqueta: "Incidencias", icono: "incidencias" }] satisfies ItemNav[]) : []),
    { href: "/vigilante/bitacora", etiqueta: "Bitácora", icono: "bitacora" },
  ];
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[420px] overflow-x-clip bg-bg pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <FondoTemporada />
      <Uso grupo="vigilancia" condominioId={condominioId} modulos={condominio.modulos} />
      <header style={{ viewTransitionName: "cabecera" }} className="sticky top-0 z-30 flex items-center justify-between rounded-b-2xl border-b border-borde-barra bg-barra shadow-[0_2px_10px_rgb(19_44_75/0.08)] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-[4.75rem] text-sobre-barra">
        <div className="flex min-w-0 items-center gap-3">
          <MarcaSAC ancho={30} fondo />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold opacity-80">SAC Condomia · Vigilancia</p>
            <p className="truncate font-extrabold" title={condominio.nombre}>{condominio.nombre}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center">
          <Link href="/vigilante/notificaciones" aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`} className="relative flex size-11 shrink-0 items-center justify-center">
            <Bell size={22} />
            {!!count && <span className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-orange px-1 text-xs font-extrabold text-tinta-fija">{count > 9 ? "9+" : count}</span>}
          </Link>
        </div>
      </header>
      {vozActiva(condominio.modulos) && <CasaLlama condominioId={condominioId} ahoraServidor={ahoraMs()} conPaquetes={moduloActivo(condominio.modulos, "paqueteria")} conVisitas={conVisitas} />}
      <main className="space-y-4 p-4">
        <AvisoPrivacidad supabase={supabase} userId={user.id} />
        <AvisoDescarga descarga={descarga} para="caseta">
          <AvisoApp caseta timbre={vozActiva(condominio.modulos)} />
        </AvisoDescarga>
        {children}
      </main>
      <NavRol items={items} />
    </div>
  );
}
