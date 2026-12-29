import { AvisoApp } from "../aviso-app";
import { AvisoDescarga } from "../residente/app/aviso-descarga";
import { descargaAndroid } from "@/lib/app-android";
import { AvisoPrivacidad } from "../aviso-privacidad";
import { contextoAdmin } from "@/lib/contexto";
import { CLAVES_MODULOS, moduloActivo } from "@/lib/modulos";
import { Menu } from "./menu";
import { BarraSuperior } from "./barra-superior";
import { BarraInferior } from "./barra-inferior";
import { TablasCajas } from "./tablas-cajas";
import { logoNavideno } from "@/lib/temporada";
import { Uso } from "../uso";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabaseBase: supabase, user, condominio, condominioId, presidente } = await contextoAdmin();
  const apagados = CLAVES_MODULOS.filter((k) => !moduloActivo(condominio.modulos, k) || (k === "uso" && !presidente));
  const { count: comoAdmin } = await supabase.from("inscripciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("rol", "administrador").eq("estado", "activo");
  const { data: perfil } = await supabase
    .from("perfiles")
    .select("es_superadmin, nombre")
    .eq("id", user.id)
    .single();
  const { count: sinLeer } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("leida_en", null);
  const descarga = await descargaAndroid(supabase, user.id, condominio.modulos, "administrador");
  return (
    <div className="suave tablas-cajas flex min-h-dvh flex-col md:flex-row pt-[calc(74px+env(safe-area-inset-top))] md:pt-[calc(4rem+env(safe-area-inset-top))]">
      <BarraSuperior condominio={condominio.nombre} logo={condominio.logo_url} navidad={logoNavideno(condominio.nombre)} nombre={perfil?.nombre ?? ""} sinLeer={sinLeer ?? 0} esSuperadmin={!!perfil?.es_superadmin} presidente={presidente} apagados={apagados} varios={(comoAdmin ?? 0) > 1} />
      <Menu condominio={condominio.nombre} varios={(comoAdmin ?? 0) > 1} apagados={apagados} />
      <main className="min-w-0 flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
        <AvisoPrivacidad supabase={supabase} userId={user.id} />
        <div className="[&>section]:mb-4">
          <AvisoDescarga descarga={descarga} para="otros">
            <AvisoApp />
          </AvisoDescarga>
        </div>
        {children}
      </main>
      <TablasCajas />
      <Uso grupo="administracion" condominioId={condominioId} modulos={condominio.modulos} />
      <BarraInferior presidente={presidente} apagados={apagados} varios={(comoAdmin ?? 0) > 1} />
    </div>
  );
}
