import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { cerrarSesion } from "@/app/acciones";
import { Tarjeta } from "../../residente/tarjeta";
import { marcarLeidas } from "../../residente/push-acciones";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Regreso } from "../regreso";
import { PushBoton } from "../../residente/push-boton";

export const metadata = { title: "Notificaciones y cuenta · Vigilancia" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoRol(["vigilante"]);
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <>
      <Regreso />
      <h1 className="sr-only">Notificaciones y cuenta</h1>
      <Tarjeta titulo="Notificaciones">
        {(data ?? []).length === 0 ? (
          <p className="text-mute">Aún no tienes notificaciones.</p>
        ) : (
          <>
            <ul className="space-y-3">
              {(data ?? []).map((n) => (
                <li key={n.id} className={`border-b border-line pb-3 text-sm ${n.leida_en ? "" : "font-semibold"}`}>
                  <p className="font-extrabold">
                    {!n.leida_en && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-orange" />}
                    {!n.leida_en && <span className="sr-only">Sin leer: </span>}
                    {n.titulo}
                  </p>
                  {n.cuerpo && <p className="break-words">{n.cuerpo}</p>}
                  <p className="text-xs text-mute">{new Date(n.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</p>
                  {n.url && (
                    <Link href={n.url} className="inline-flex min-h-11 items-center text-sm underline">
                      Abrir
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mt-3">
                <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold">Marcar todas como leídas</BotonEnvio>
              </form>
            )}
          </>
        )}
      </Tarjeta>
      <Tarjeta titulo="Cuenta">
        <div className="space-y-2">
          <Link href="/vigilante/cuenta" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface px-3 text-center text-sm font-extrabold">
            Mi cuenta, privacidad y términos
          </Link>
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface px-3 text-center text-sm font-extrabold">
            Cambiar de rol o usar un código de invitación
          </Link>
          <form action={cerrarSesion} className="pt-3">
            <BotonConfirmar mensaje="¿Cerrar la sesión de vigilancia en este teléfono?" className="min-h-11 w-full touch-manipulation border-2 border-navy bg-surface text-sm font-extrabold">Cerrar sesión</BotonConfirmar>
          </form>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Avisos en tu teléfono">
        <PushBoton />
      </Tarjeta>
    </>
  );
}
