import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { Aviso, botonPrimario, campo, Titulo } from "../../ui";
import { actualizarCuenta, crearCuenta } from "../../finanzas-acciones";

export default async function Cuentas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("cuentas").select("*").eq("condominio_id", condominioId).order("creado_en");
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

  return (
    <>
      <Link href="/admin/finanzas" className="text-sm underline">
        ← Finanzas
      </Link>
      <Titulo>Cuentas bancarias y caja</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Cada cuenta parte de un saldo inicial en una fecha. El reporte suma a ese saldo los pagos recibidos y los otros ingresos, y resta los gastos aprobados de la cuenta, para mostrar el saldo al cierre de cada mes.
        Asigna la cuenta al registrar cada pago, ingreso o gasto.
      </p>

      <form action={crearCuenta} className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_1fr_1fr_auto] md:items-end">
        <h2 className="text-xl md:col-span-5">Nueva cuenta</h2>
        <label className="block text-sm font-semibold">
          Nombre
          <input name="nombre" required placeholder="Banco, Caja chica…" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            <option value="banco">Banco</option>
            <option value="caja">Caja (efectivo)</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Saldo inicial
          <input name="saldo_inicial" type="number" step="0.01" defaultValue={0} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Saldo al día
          <input name="fecha_saldo" type="date" defaultValue={hoy} required className={campo} />
        </label>
        <button className={botonPrimario}>Crear</button>
      </form>

      <div className="space-y-3">
        {(data ?? []).length === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay cuentas.</p>}
        {(data ?? []).map((c) => (
          <form key={c.id} action={actualizarCuenta.bind(null, c.id)} className="grid gap-3 border-2 border-navy bg-surface p-4 md:grid-cols-[2fr_1fr_1fr_auto_auto] md:items-end">
            <label className="block text-sm font-semibold">
              Nombre ({c.tipo === "caja" ? "caja" : "banco"})
              <input name="nombre" required defaultValue={c.nombre} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Saldo inicial
              <input name="saldo_inicial" type="number" step="0.01" defaultValue={Number(c.saldo_inicial)} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Saldo al día
              <input name="fecha_saldo" type="date" defaultValue={c.fecha_saldo} required className={campo} />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="activa" defaultChecked={c.activa} className="size-5 accent-[#8cc56f]" />
              Activa
            </label>
            <button className="min-h-11 border-2 border-navy px-4 font-extrabold">Guardar</button>
          </form>
        ))}
      </div>
    </>
  );
}
