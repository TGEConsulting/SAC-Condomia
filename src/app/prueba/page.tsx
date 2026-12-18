import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { FormularioPrueba } from "./formulario";

export const metadata = {
  title: "Prueba gratis",
  description: "Crea la cuenta de tu condominio en SAC Condomia y pruébala gratis, sin tarjeta.",
};

/** Alta por cuenta propia: la duración y si la prueba está abierta los fija el superadministrador (Panel maestro › Pruebas). */
export default async function Prueba() {
  const supabase = await createClient();
  const { data } = await supabase.from("prueba_config").select("dias, abierta").eq("id", true).maybeSingle();
  const dias = data?.dias ?? 14;

  if (data && !data.abierta)
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          <h1 className="text-3xl">Prueba gratis</h1>
          <p className="border-2 border-navy bg-amber-soft p-4 font-semibold text-amber">
            Por ahora no estamos abriendo pruebas nuevas. Pide una demostración y te contactamos.
          </p>
          <Link href="/plataforma#demo" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-6 font-extrabold">
            Solicitar demostración
          </Link>
        </div>
      </main>
    );

  return <FormularioPrueba dias={dias} />;
}
