import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cerrarSesion } from "../acciones";

const TABS = [
  { href: "/maestro", etiqueta: "Condominios" },
  { href: "/maestro/soporte", etiqueta: "Soporte" },
  { href: "/maestro/inscripciones", etiqueta: "Inscripciones" },
  { href: "/maestro/demos", etiqueta: "Demostraciones" },
  { href: "/maestro/planes", etiqueta: "Planes" },
  { href: "/maestro/retencion", etiqueta: "Retención" },
  { href: "/maestro/respaldos", etiqueta: "Respaldos" },
];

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
    <div className="mx-auto w-full max-w-[1360px] p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-navy pb-4 pr-14">
        <div>
          <p className="text-sm font-semibold text-orange-dark">TGE Consulting</p>
          <h1 className="text-3xl">Panel maestro</h1>
        </div>
        <nav className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="min-h-11 border-2 border-navy bg-surface px-4 py-2.5 font-extrabold"
            >
              {t.etiqueta}
            </Link>
          ))}
          <Link href="/seleccionar-condominio?cambiar=1" className="min-h-11 px-4 py-2.5 font-semibold underline">
            Cambiar de rol o condominio
          </Link>
          <form action={cerrarSesion}>
            <button className="min-h-11 px-4 py-2.5 font-semibold underline">Salir</button>
          </form>
        </nav>
      </header>
      <div className="py-6">{children}</div>
    </div>
  );
}
