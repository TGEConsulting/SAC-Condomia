import { contextoRol } from "@/lib/contexto";
import { CuentaRol } from "@/app/cuenta-rol";

export const metadata = { title: "Cuenta · Proveedor" };

export default async function Cuenta() {
  const { supabase, user, condominio } = await contextoRol(["proveedor"]);
  return <CuentaRol supabase={supabase} user={user} condominio={condominio.nombre} rol="Proveedor" />;
}
