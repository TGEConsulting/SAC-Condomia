import { contextoRol } from "@/lib/contexto";
import { ShellRol } from "../shell-rol";
import type { ItemNav } from "../nav-rol";

const ITEMS: ItemNav[] = [
  { href: "/proveedor", etiqueta: "Inicio", icono: "inicio" },
  { href: "/proveedor/ordenes", etiqueta: "Órdenes", icono: "ordenes" },
  { href: "/proveedor/historial", etiqueta: "Historial", icono: "historial" },
  { href: "/proveedor/cuenta", etiqueta: "Cuenta", icono: "cuenta" },
];

export default async function ProveedorLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio } = await contextoRol(["proveedor"]);
  return (
    <ShellRol supabase={supabase} userId={user.id} rol="Proveedor" condominio={condominio.nombre} logoUrl={condominio.logo_url} notificaciones="/proveedor/notificaciones" items={ITEMS}>
      {children}
    </ShellRol>
  );
}
