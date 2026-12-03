import Link from "next/link";
import { QrCode, UserRound, Package, Flag, ClipboardList, ShieldAlert, HardHat } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { cerrarSesion } from "@/app/acciones";
import { hoyISO } from "@/lib/fechas";
import { emitirSOS } from "./acciones";
import { PreguntaSalida } from "./pregunta-salida";

const HORAS_PARA_PREGUNTAR = 3;

const BOTONES = [
  { href: "/vigilante/validar", etiqueta: "Validar QR", icono: QrCode, modulo: "visitas" },
  { href: "/vigilante/sin-qr", etiqueta: "Visita sin QR", icono: UserRound, modulo: "visitas" },
  { href: "/vigilante/proveedores", etiqueta: "Proveedores", icono: HardHat, modulo: "proveedores" },
  { href: "/vigilante/paquetes", etiqueta: "Registrar paquete", icono: Package, modulo: "paqueteria" },
  { href: "/vigilante/ronda", etiqueta: "Iniciar ronda", icono: Flag, modulo: "rondas" },
];

export default async function Inicio({ searchParams }: { searchParams: Promise<{ sos?: string; salida?: string }> }) {
  const { sos, salida } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const on = (k: string) => moduloActivo(condominio.modulos, k);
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
  const { count: visitasDentro } = await supabase
    .from("visitas")
    .select("id", { count: "exact", head: true })
    .eq("condominio_id", condominioId)
    .eq("estado", "ingreso")
    .is("salida_en", null)
    .not("ingreso_en", "is", null);

  // Visitas que llevan varias horas dentro: se pregunta a la caseta si ya salieron.
  const hoy = hoyISO();
  const { data: muchoTiempo } = on("visitas")
    ? await supabase
        .from("visitas")
        .select("id, visitante, unidad, ingreso_en")
        .eq("condominio_id", condominioId)
        .eq("estado", "ingreso")
        .is("salida_en", null)
        .lt("ingreso_en", new Date(Date.now() - HORAS_PARA_PREGUNTAR * 3600000).toISOString())
        .order("ingreso_en")
        .limit(20)
    : { data: null };
  const entro = (iso: string) => {
    const d = new Date(iso);
    const dia = d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
    const hora = d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" });
    return dia === hoy ? `hoy a las ${hora}` : `el ${d.toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" })} a las ${hora}`;
  };

  return (
    <>
      {salida && <p role="status" className="bg-green-soft p-3 font-semibold">Salida registrada.</p>}
      {!!muchoTiempo?.length && <PreguntaSalida visitas={muchoTiempo.map((v) => ({ id: v.id, visitante: v.visitante, unidad: v.unidad, entro: entro(v.ingreso_en as string) }))} />}
      {sos && (
        <p role="status" className="bg-red-soft p-3 font-semibold text-red">
          {sos === "error"
            ? "No se pudo enviar el SOS. Intenta de nuevo o llama a la administración."
            : sos === "reciente"
              ? "Ya se envió una alerta SOS hace unos segundos; la administración ya fue avisada. Si es otra emergencia, espera 30 segundos o llama a la administración."
              : "Alerta SOS enviada a la administración y al comité."}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        {BOTONES.filter((b) => on(b.modulo)).map(({ href, etiqueta, icono: Icono }) => (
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

      {on("visitas") && (
        <Link
          href="/vigilante/visitas"
          className="flex min-h-14 items-center justify-between border-2 border-navy bg-surface px-4 font-extrabold"
        >
          Visitas esperadas
          <span className="bg-orange px-3 py-1 text-[#132c4b]">{visitasEsperadas ?? 0}</span>
        </Link>
      )}

      {on("visitas") && (
        <Link
          href="/vigilante/salidas"
          className="flex min-h-14 items-center justify-between border-2 border-navy bg-surface px-4 font-extrabold"
        >
          Visitas se retiran
          <span className="bg-orange px-3 py-1 text-[#132c4b]">{visitasDentro ?? 0}</span>
        </Link>
      )}

      {on("paqueteria") && (
        <Link
          href="/vigilante/paquetes-esperados"
          className="flex min-h-14 items-center justify-between border-2 border-navy bg-surface px-4 font-extrabold"
        >
          Paquetes esperados
          <span className="bg-orange px-3 py-1 text-[#132c4b]">{count ?? 0}</span>
        </Link>
      )}

      <Link
        href="/vigilante/bitacora"
        className="flex min-h-14 items-center gap-3 border-2 border-navy bg-surface px-4 font-extrabold"
      >
        <ClipboardList size={20} /> Bitácora
      </Link>

      <details className="border-2 border-navy bg-red-soft">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-center gap-3 text-xl font-extrabold text-red">
          <ShieldAlert size={28} /> SOS
        </summary>
        <form action={emitirSOS} className="space-y-3 border-t-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold">Confirma el tipo de emergencia. Se avisará de inmediato a la administración y al comité.</p>
          <select name="motivo" className="min-h-11 w-full rounded-lg border border-line bg-bg px-3" defaultValue="Otra emergencia">
            {["Médica", "Incendio", "Robo o intrusión", "Riña o agresión", "Otra emergencia"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input name="detalle" maxLength={200} placeholder="Detalle (opcional)" className="min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          <button className="min-h-14 w-full border-2 border-navy bg-red-soft text-lg font-extrabold text-red">Enviar alerta SOS</button>
        </form>
      </details>

      <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center text-sm font-semibold underline">
        Cambiar de rol o usar un código de invitación
      </Link>

      <form action={cerrarSesion}>
        <button className="min-h-11 w-full text-sm font-semibold underline">Cerrar sesión</button>
      </form>
    </>
  );
}
