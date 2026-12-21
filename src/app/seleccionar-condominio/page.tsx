import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { elegirCondominio, cerrarSesion } from "../acciones";
import { BotonEnvio } from "../admin/componentes";

export const metadata = { title: "Elige tu condominio" };

const ROLES: Record<string, string> = {
  administrador: "Administrador",
  vigilante: "Vigilante",
  residente: "Residente",
  comite: "Residente del comité",
  contador: "Contador (solo lectura)",
  proveedor: "Proveedor",
};

export default async function Seleccionar({
  searchParams,
}: {
  searchParams: Promise<{ cambiar?: string }>;
}) {
  const { cambiar } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("es_superadmin")
    .eq("id", user.id)
    .single();

  const { data: ins } = await supabase
    .from("inscripciones")
    .select("id, rol, unidad, presidente, comite, condominio_id, condominios(nombre, estatus)")
    .eq("user_id", user.id)
    .eq("estado", "activo");

  const lista = (ins ?? []).filter(
    (i) => (i.condominios as unknown as { estatus: string } | null)?.estatus !== "suspendido",
  );

  // Condominios suspendidos donde la cuenta es administradora: pueden pagar la suscripción para reactivarlos.
  const suspendidos = (ins ?? []).filter((i) => i.rol === "administrador" && (i.condominios as unknown as { estatus: string } | null)?.estatus === "suspendido");

  if (perfil?.es_superadmin && lista.length === 0 && suspendidos.length === 0) redirect("/panel");
  // Con una sola inscripción se entra directo; la cookie se fija en una ruta, no al dibujar la página
  if (lista.length === 1 && suspendidos.length === 0 && !cambiar) redirect(`/seleccionar-condominio/elegir?id=${lista[0].id}`);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl">Elige tu condominio</h1>
      {suspendidos.length > 0 && (
        <section className="space-y-3 border-2 border-navy bg-amber-soft p-4">
          <h2 className="text-lg text-amber">Condominios suspendidos</h2>
          <ul className="space-y-2">
            {suspendidos.map((i) => (
              <li key={i.id}>
                <Link href={`/seleccionar-condominio/elegir?id=${i.id}&destino=suscripcion`} className="flex min-h-11 items-center justify-between gap-3 border-2 border-navy bg-surface px-4 font-extrabold">
                  {(i.condominios as unknown as { nombre: string }).nombre}
                  <span className="text-sm underline">Ver suscripción</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lista.length === 0 && suspendidos.length > 0 ? null : lista.length === 0 ? (
        <p className="bg-amber-soft p-4 font-semibold text-amber">
          Tu cuenta aún no tiene una inscripción activa. Pide a tu administrador un código de invitación.
        </p>
      ) : (
        <ul className="space-y-3">
          {lista.map((i) => (
            <li key={i.id}>
              <form action={elegirCondominio.bind(null, i.id)}>
                <BotonEnvio pendiente="Entrando…" className="min-h-11 w-full touch-manipulation border-2 border-navy bg-surface p-4 text-left shadow-[6px_6px_0_var(--navy)]">
                  <span className="block font-extrabold">
                    {(i.condominios as unknown as { nombre: string }).nombre}
                  </span>
                  <span className="text-sm text-mute">
                    {i.presidente ? "Presidente" : i.rol === "comite" ? "Residente" : ROLES[i.rol]}
                    {i.comite || i.rol === "comite" ? " · Comité" : ""}
                    {i.unidad ? ` · Unidad ${i.unidad}` : ""}
                  </span>
                </BotonEnvio>
              </form>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-6 text-sm font-semibold">
        <Link href="/invitacion" className="inline-flex min-h-11 items-center underline">
          Tengo un código de invitación
        </Link>
        <form action={cerrarSesion}>
          <BotonEnvio className="inline-flex min-h-11 items-center underline" pendiente="Cerrando…">Cerrar sesión</BotonEnvio>
        </form>
      </div>
    </main>
  );
}
