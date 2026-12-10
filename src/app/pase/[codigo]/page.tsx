import { createClient } from "@/lib/supabase/server";
import { PaseQR } from "@/app/residente/visitas/pase";
import { Actualizar } from "@/app/actualizar";

export const metadata = { title: "Tu pase de visita · SAC Condomia", robots: { index: false, follow: false } };

/** Pase de visita que el residente comparte: la persona invitada lo abre sin cuenta y muestra el QR en la caseta. */
export default async function Pase({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const limpio = codigo.replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase();
  const supabase = await createClient();
  const { data } = await supabase.rpc("pase_publico", { p_codigo: limpio });
  const pase = (data as { condominio: string; visitante: string; fecha: string; horario: string | null; tipo: string; estado: string; fecha_hasta: string | null }[] | null)?.[0];

  return (
    <main className="suave mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-6">
      {pase ? (
        <>
          <div className="text-center">
            <p className="text-sm font-semibold text-orange-dark">SAC Condomia</p>
            <h1 className="text-3xl">Pase de visita</h1>
            <p className="mt-1 font-semibold">{pase.condominio}</p>
          </div>
          <section className="space-y-1 rounded-xl border border-line bg-surface p-4 text-center">
            <p className="text-xl font-extrabold">{pase.visitante}</p>
            <p className="text-sm text-mute">
              {pase.fecha_hasta
                ? `Del ${new Date(`${pase.fecha}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long" })} al ${new Date(`${pase.fecha_hasta}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}`
                : new Date(`${pase.fecha}T12:00:00`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })}
              {pase.horario ? ` · ${pase.horario}` : ""}
            </p>
          </section>
          {pase.estado === "ingreso" ? (
            <p className="rounded-lg bg-amber-soft p-3 text-center text-sm font-semibold text-amber">Este pase ya fue utilizado.</p>
          ) : (
            <>
              <Actualizar />
              <PaseQR codigo={limpio} paraVisita />
              <p className="text-center text-xs text-mute">{pase.fecha_hasta ? "Muestra este código en la caseta de vigilancia. Sirve todos los días del rango, dentro del horario indicado." : "Muestra este código en la caseta de vigilancia. Es de un solo uso y válido solo para la fecha indicada."}</p>
            </>
          )}
        </>
      ) : (
        <div className="space-y-2 text-center">
          <h1 className="text-3xl">Pase no disponible</h1>
          <p className="text-mute">El pase no existe, ya venció o fue cancelado. Pide a tu anfitrión que genere uno nuevo.</p>
        </div>
      )}
    </main>
  );
}
