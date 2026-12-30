import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Enlace as Link } from "@/app/enlace";
import { Tarjeta } from "@/app/residente/tarjeta";
import { createClient } from "@/lib/supabase/server";
import { puedeUsarHuella } from "@/lib/huella";
import { ControlHuella } from "./control";

export const metadata = { title: "Entrar con huella" };

/** Para los roles que no tienen pantalla de cuenta (administración y contador). Sirve a cualquiera que la pueda usar. */
export default async function Huella() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const puede = await puedeUsarHuella(supabase, user.id, await cookies());
  return (
    <main className="mx-auto w-full max-w-md space-y-4 p-6 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      <Link href="/panel" className="inline-flex min-h-11 items-center text-sm font-semibold underline">
        ← Volver
      </Link>
      <Tarjeta titulo="Entrar con huella" principal>
        {puede ? (
          <ControlHuella
            correo={user.email ?? ""}
            siNo={<p className="text-sm">Este aparato todavía no puede. Necesita huella, rostro o PIN configurado y, en la app de Android, la versión más nueva de Condomia.</p>}
          />
        ) : (
          <p className="text-sm">Aquí se entra con contraseña. En el celular de la caseta y en las cuentas de vigilancia no se usa huella, porque lo comparten varias personas.</p>
        )}
      </Tarjeta>
    </main>
  );
}
