import { contextoRol } from "@/lib/contexto";
import { logoNavideno } from "@/lib/temporada";
import { AvisoDescarga } from "../residente/app/aviso-descarga";
import { descargaAndroid } from "@/lib/app-android";
import { AvisoPrivacidad } from "../aviso-privacidad";
import { TablasCajas } from "../admin/tablas-cajas";
import { BarraContador } from "./barra";
import { Uso } from "../uso";

export default async function ContadorLayout({ children }: { children: React.ReactNode }) {
  const { supabaseBase: supabase, user, condominio, condominioId } = await contextoRol(["contador"]);
  const { data: perfil } = await supabase.from("perfiles").select("es_superadmin, nombre").eq("id", user.id).single();
  const descarga = await descargaAndroid(supabase, user.id, condominio.modulos, "contador");
  return (
    <div className="suave tablas-cajas min-h-dvh pt-[calc(4rem+env(safe-area-inset-top))]">
      <BarraContador condominio={condominio.nombre} logo={condominio.logo_url} navidad={logoNavideno(condominio.nombre)} nombre={perfil?.nombre ?? ""} esSuperadmin={!!perfil?.es_superadmin} />
      <TablasCajas />
      <Uso grupo="otros" condominioId={condominioId} modulos={condominio.modulos} />
      <main className="mx-auto w-full max-w-[1360px] p-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
        <AvisoPrivacidad supabase={supabase} userId={user.id} />
        <div className="[&>section]:mb-4">
          <AvisoDescarga descarga={descarga} para="reportes" />
        </div>
        {children}
      </main>
    </div>
  );
}
