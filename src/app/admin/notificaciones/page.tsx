import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { PushBoton } from "../../residente/push-boton";
import { marcarLeidas } from "../../residente/push-acciones";
import { Titulo, botonSecundario } from "../ui";

export const metadata = { title: "Notificaciones · Administración" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoAdmin();
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <div className="max-w-2xl space-y-4">
      <Titulo>Notificaciones</Titulo>
      <section className="border-2 border-navy bg-surface p-4">
        <h2 className="mb-2 text-lg font-extrabold">Avisos en tu teléfono</h2>
        <PushBoton />
      </section>
      <section className="border-2 border-navy bg-surface p-4">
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
                  {n.cuerpo && <p>{n.cuerpo}</p>}
                  <p className="text-xs text-mute">{new Date(n.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</p>
                  {n.url && (
                    <Link href={n.url} aria-label={`Abrir: ${n.titulo}`} className="inline-flex min-h-11 min-w-11 items-center text-sm font-semibold underline">
                      Abrir
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mt-3">
                <button className={`${botonSecundario} w-full`}>Marcar todas como leídas</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
