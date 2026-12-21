import { BotonEnvio } from "@/app/admin/componentes";
import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { Tarjeta } from "../tarjeta";
import { marcarLeidas } from "../push-acciones";
import { PushBoton } from "../push-boton";
import { Regreso } from "../regreso";

export const metadata = { title: "Notificaciones · Residente" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoRol(["residente"]);
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <>
      <Regreso href="/residente">Inicio</Regreso>
      <h1 className="sr-only">Notificaciones</h1>
      <Tarjeta titulo="Avisos en tu teléfono">
        <PushBoton />
      </Tarjeta>
      <Tarjeta titulo="Notificaciones">
        {(data ?? []).length === 0 ? (
          <p className="text-mute">Aún no tienes notificaciones.</p>
        ) : (
          <>
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mb-3">
                <BotonEnvio className="min-h-11 w-full rounded-lg border border-mute bg-surface font-extrabold" pendiente="Marcando…">Marcar todas como leídas ({sinLeer})</BotonEnvio>
              </form>
            )}
            <ul className="space-y-3">
              {(data ?? []).map((n) => (
                <li key={n.id} className={`border-b border-line pb-3 text-sm ${n.leida_en ? "" : "font-semibold"}`}>
                  <p className="font-extrabold">
                    {!n.leida_en && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-orange" />}
                    {!n.leida_en && <span className="sr-only">Sin leer: </span>}
                    {n.titulo}
                  </p>
                  {n.cuerpo && <p>{n.cuerpo}</p>}
                  <p className="text-xs text-mute">{new Date(n.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</p>
                  {n.url && (
                    <Link href={n.url} aria-label={`Abrir: ${n.titulo}`} className="inline-flex min-h-11 touch-manipulation items-center text-sm font-semibold underline">
                      Abrir
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Tarjeta>
    </>
  );
}
