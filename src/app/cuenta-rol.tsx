import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Salir } from "@/app/salir";
import { PushBoton } from "@/app/residente/push-boton";
import { Tarjeta } from "@/app/residente/tarjeta";
import { TarjetaHuella } from "@/app/huella/tarjeta";

/** Pestaña «Cuenta» de la aplicación móvil de un rol: datos de la persona, avisos en el teléfono, cambio de rol y cierre de sesión. */
export async function CuentaRol({ supabase, user, condominio, rol }: { supabase: SupabaseClient; user: { id: string; email?: string | null }; condominio: string; rol: string }) {
  const { data: perfil } = await supabase.from("perfiles").select("nombre").eq("id", user.id).single();
  return (
    <>
      <h1 className="sr-only">Cuenta</h1>
      <Tarjeta titulo="Mi cuenta">
        <p className="font-extrabold">{perfil?.nombre}</p>
        <p className="break-all text-sm text-mute">{user.email}</p>
        <p className="mt-1 text-sm">
          {condominio} · {rol}
        </p>
      </Tarjeta>
      {/* La tarjeta se oculta mientras el botón no tenga nada que mostrar (teléfono sin avisos, o app sin instalar en iPhone). */}
      <div className="[&:not(:has(section>div))]:hidden">
        <Tarjeta titulo="Avisos en tu teléfono">
          <PushBoton />
        </Tarjeta>
      </div>
      <TarjetaHuella supabase={supabase} user={user} />
      <Tarjeta>
        <div className="flex flex-col gap-1 text-sm font-semibold">
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center underline">
            Cambiar de rol o usar un código de invitación
          </Link>
          <Link href="/privacidad" className="flex min-h-11 items-center underline">
            Aviso de privacidad
          </Link>
          <Link href="/terminos" className="flex min-h-11 items-center underline">
            Términos y condiciones
          </Link>
          <Link href="/eliminar-cuenta" className="flex min-h-11 items-center underline">
            Eliminar mi cuenta
          </Link>
        </div>
        <Salir className="mt-2">
          <button className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold">Cerrar sesión</button>
        </Salir>
      </Tarjeta>
    </>
  );
}
