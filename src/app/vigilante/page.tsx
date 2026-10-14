import Link from "next/link";
import { QrCode, UserRound, Package, Flag, ClipboardList, ShieldAlert, HardHat } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { cerrarSesion } from "@/app/acciones";
import { hoyISO } from "@/lib/fechas";
import { emitirSOS } from "./acciones";

const BOTONES = [
  { href: "/vigilante/validar", etiqueta: "Validar QR", icono: QrCode },
  { href: "/vigilante/sin-qr", etiqueta: "Visita sin QR", icono: UserRound },
  { href: "/vigilante/proveedores", etiqueta: "Proveedores", icono: HardHat },
  { href: "/vigilante/paquetes", etiqueta: "Registrar paquete", icono: Package },
  { href: "/vigilante/ronda", etiqueta: "Iniciar ronda", icono: Flag },
];

export default async function Inicio({ searchParams }: { searchParams: Promise<{ sos?: string }> }) {
  const { sos } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const { count } = await supabase
    .from("paquetes")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "esperado");
  const { count: visitasEsperadas } = await supabase
    .from("visitas")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .eq("fecha", hoyISO());

  return (
    <>
      {sos && (
        <p role="status" className="bg-red-soft p-3 font-semibold text-red">
          Alerta SOS enviada a la administración.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        {BOTONES.map(({ href, etiqueta, icono: Icono }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-32 flex-col items-center justify-center gap-2 border-2 border-navy bg-green p-3 text-center text-lg font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]"
          >
            <Icono size={32} />
            {etiqueta}
          </Link>
        ))}
      </div>

      <Link
        href="/vigilante/visitas"
        className="flex min-h-14 items-center justify-between border-2 border-navy bg-surface px-4 font-extrabold"
      >
        Visitas esperadas
        <span className="bg-orange px-3 py-1 text-[#132c4b]">{visitasEsperadas ?? 0}</span>
      </Link>

      <Link
        href="/vigilante/paquetes-esperados"
        className="flex min-h-14 items-center justify-between border-2 border-navy bg-surface px-4 font-extrabold"
      >
        Paquetes esperados
        <span className="bg-orange px-3 py-1 text-[#132c4b]">{count ?? 0}</span>
      </Link>

      <Link
        href="/vigilante/bitacora"
        className="flex min-h-14 items-center gap-3 border-2 border-navy bg-surface px-4 font-extrabold"
      >
        <ClipboardList size={20} /> Bitácora
      </Link>

      <form action={emitirSOS}>
        <button className="flex min-h-16 w-full items-center justify-center gap-3 border-2 border-navy bg-red-soft text-xl font-extrabold text-red">
          <ShieldAlert size={28} /> SOS
        </button>
      </form>

      <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center text-sm font-semibold underline">
        Cambiar de rol o usar un código de invitación
      </Link>

      <form action={cerrarSesion}>
        <button className="min-h-11 w-full text-sm font-semibold underline">Cerrar sesión</button>
      </form>
    </>
  );
}
