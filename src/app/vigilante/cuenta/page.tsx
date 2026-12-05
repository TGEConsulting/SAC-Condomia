import { contextoRol } from "@/lib/contexto";
import { CuentaRol } from "@/app/cuenta-rol";

export default async function Cuenta() {
  const { supabase, user, condominio } = await contextoRol(["vigilante"]);
  return <CuentaRol supabase={supabase} user={user} condominio={condominio.nombre} rol="Vigilancia" />;
}
