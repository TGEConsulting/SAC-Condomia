import { contextoRol } from "@/lib/contexto";
import { ShellRol } from "../shell-rol";
import type { ItemNav } from "../nav-rol";

const ITEMS: ItemNav[] = [
  { href: "/comite", etiqueta: "Inicio", icono: "inicio" },
  { href: "/comite/finanzas", etiqueta: "Finanzas", icono: "finanzas" },
  { href: "/comite/comunidad", etiqueta: "Comunidad", icono: "comunidad" },
  { href: "/comite/auditoria", etiqueta: "Bitácora", icono: "bitacora" },
  { href: "/comite/cuenta", etiqueta: "Cuenta", icono: "cuenta" },
];

export default async function ComiteLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio } = await contextoRol(["comite"]);
  return (
    <ShellRol supabase={supabase} userId={user.id} rol="Comité" condominio={condominio.nombre} logoUrl={condominio.logo_url} notificaciones="/comite/notificaciones" items={ITEMS}>
      {children}
    </ShellRol>
  );
}
