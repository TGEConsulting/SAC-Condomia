import Link from "next/link";
import { AvisoApp } from "../aviso-app";
import { contextoAdmin } from "@/lib/contexto";
import { cerrarSesion } from "../acciones";
import { Menu } from "./menu";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio } = await contextoAdmin();
  const { count: comoAdmin } = await supabase.from("inscripciones").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("rol", "administrador").eq("estado", "activo");
  const { data: perfil } = await supabase
    .from("perfiles")
    .select("es_superadmin")
    .eq("id", user.id)
    .single();
  return (
    <div className="suave flex min-h-screen flex-col md:flex-row">
      <Menu condominio={condominio.nombre} logo={condominio.logo_url} varios={(comoAdmin ?? 0) > 1} />
      <div className="min-w-0 flex-1 p-6">
        <div className="mb-6 flex flex-wrap justify-end gap-2 pr-14">
          {perfil?.es_superadmin && (
            <Link href="/maestro" className="flex min-h-11 items-center px-3 font-semibold underline">
              Panel maestro
            </Link>
          )}
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center px-3 font-semibold underline">
            Cambiar condominio
          </Link>
          <form action={cerrarSesion}>
            <button className="min-h-11 px-3 font-semibold underline">Cerrar sesión</button>
          </form>
        </div>
        <AvisoApp />
        {children}
      </div>
    </div>
  );
}
