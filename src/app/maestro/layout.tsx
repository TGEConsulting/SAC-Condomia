import { EnlaceMenu as Link } from "../enlace-menu";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cerrarSesion } from "../acciones";
import { BotonEnvio } from "../admin/componentes";
import { TablasCajas } from "../admin/tablas-cajas";
import { PestanasMaestro } from "./pestanas";

export default async function MaestroLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase
    .from("perfiles")
    .select("es_superadmin")
    .eq("id", user.id)
    .single();
  if (!data?.es_superadmin) redirect("/panel");

  return (
    // «tablas-cajas»: en celular cada renglón de las tablas se muestra como una caja (ver globals.css), igual que en el contador.
    <div className="suave tablas-cajas mx-auto w-full max-w-[1360px] p-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:p-6">
      <TablasCajas />
      <header className="border-b-2 border-navy pb-3">
        {/* Solo el renglón del título deja libre la esquina del botón de tema. */}
        <div className="flex items-center justify-between gap-x-4 pr-14 md:pr-16">
          <div>
            <p className="text-sm font-semibold text-orange-dark">TGE Consulting</p>
            <h1 className="text-2xl sm:text-3xl">Panel maestro</h1>
          </div>
        </div>
        {/* En celular las secciones van en una tira que se desplaza de lado, en un solo renglón. */}
        <nav aria-label="Secciones del panel maestro" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 md:flex-wrap md:overflow-visible md:pb-0">
          <PestanasMaestro />
        </nav>
        <div className="mt-1 flex items-center gap-x-4 text-sm">
          <Link href="/seleccionar-condominio?cambiar=1" className="inline-flex min-h-11 items-center font-semibold underline">
            Cambiar de rol o condominio
          </Link>
          <form action={cerrarSesion} className="ml-auto">
            <BotonEnvio className="inline-flex min-h-11 items-center px-2 font-semibold underline" pendiente="Saliendo…">
              Salir
            </BotonEnvio>
          </form>
        </div>
      </header>
      <main className="py-6">{children}</main>
    </div>
  );
}
