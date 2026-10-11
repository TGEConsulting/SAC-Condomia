import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Cliente con llave de servicio: se salta el RLS. Úsese solo en el servidor y tras validar permisos. */
export function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
