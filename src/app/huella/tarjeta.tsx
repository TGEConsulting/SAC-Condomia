import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Tarjeta } from "@/app/residente/tarjeta";
import { puedeUsarHuella } from "@/lib/huella";
import { ControlHuella } from "./control";

/** En la pantalla de cuenta de cada rol. Se oculta en los aparatos que no pueden y a quien no se le ofrece. */
export async function TarjetaHuella({ supabase, user }: { supabase: SupabaseClient; user: { id: string; email?: string | null } }) {
  if (!user.email || !(await puedeUsarHuella(supabase, user.id, await cookies()))) return null;
  return (
    <div className="[&:not(:has(section>div))]:hidden">
      <Tarjeta titulo="Entrar con huella" id="huella">
        <ControlHuella correo={user.email} />
      </Tarjeta>
    </div>
  );
}
