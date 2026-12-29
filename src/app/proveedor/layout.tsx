import { contextoRol } from "@/lib/contexto";
import { ShellRol } from "../shell-rol";
import type { ItemNav } from "../nav-rol";
import { descargaAndroid } from "@/lib/app-android";
import { Uso } from "../uso";

const ITEMS: ItemNav[] = [
  { href: "/proveedor", etiqueta: "Inicio", icono: "inicio" },
  { href: "/proveedor/ordenes", etiqueta: "Órdenes", icono: "ordenes" },
  { href: "/proveedor/historial", etiqueta: "Historial", icono: "historial" },
  { href: "/proveedor/cuenta", etiqueta: "Cuenta", icono: "cuenta" },
];

export default async function ProveedorLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, condominio, condominioId } = await contextoRol(["proveedor"]);
  const descarga = await descargaAndroid(supabase, user.id, condominio.modulos, "proveedor");
  return (
    <ShellRol supabase={supabase} userId={user.id} rol="Proveedor" condominio={condominio.nombre} logoUrl={condominio.logo_url} notificaciones="/proveedor/notificaciones" items={ITEMS} descarga={descarga}>
      <Uso grupo="otros" condominioId={condominioId} modulos={condominio.modulos} />
      {children}
    </ShellRol>
  );
}
