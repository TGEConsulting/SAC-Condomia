import { Enlace as Link } from "@/app/enlace";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { RUTA_POR_ROL, type Rol } from "@/lib/contexto";
import { cerrarSesion } from "../acciones";
import { BotonEnvio } from "../admin/componentes";

export const metadata = { title: "Panel" };

export default async function Panel() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("nombre, es_superadmin")
    .eq("id", user.id)
    .single();

  const id = (await cookies()).get("inscripcion_activa")?.value;
  const { data: ins } = id
    ? await supabase
        .from("inscripciones")
        .select("rol, unidad, condominios(nombre)")
        .eq("id", id)
        .eq("user_id", user.id)
        .single()
    : { data: null };

  if (!ins && !perfil?.es_superadmin) redirect("/seleccionar-condominio");
  if (ins?.rol && RUTA_POR_ROL[ins.rol as Rol] !== "/panel") redirect(RUTA_POR_ROL[ins.rol as Rol]);

  const condominio = (ins?.condominios as unknown as { nombre: string } | null)?.nombre;

  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-4 p-6">
      <p className="font-semibold text-orange-dark">
        {perfil?.es_superadmin ? "Superadministrador TGE" : condominio}
      </p>
      <h1 className="text-4xl">Hola, {perfil?.nombre}</h1>
      <p className="text-mute">
        {ins ? `Rol: ${ins.rol}${ins.unidad ? ` · Unidad ${ins.unidad}` : ""}` : "Panel maestro"}
      </p>
      {perfil?.es_superadmin && (
        <Link
          href="/maestro"
          className="inline-block min-h-11 border-2 border-navy bg-orange px-6 py-2.5 font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)]"
        >
          Ir al panel maestro
        </Link>
      )}
      {perfil?.es_superadmin && (
        <div>
          <Link href="/seleccionar-condominio?cambiar=1" className="inline-block min-h-11 border-2 border-navy bg-surface px-6 py-2.5 font-extrabold">
            Cambiar de rol o condominio
          </Link>
        </div>
      )}
      <form action={cerrarSesion}>
        <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-6 font-extrabold" pendiente="Cerrando…">
          Cerrar sesión
        </BotonEnvio>
      </form>
    </main>
  );
}
