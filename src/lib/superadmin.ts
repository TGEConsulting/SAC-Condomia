import "server-only";
import { createClient } from "@/lib/supabase/server";

/** true si la sesión actual es del superadministrador. */
export async function esSuperadmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  return !!data?.es_superadmin;
}
