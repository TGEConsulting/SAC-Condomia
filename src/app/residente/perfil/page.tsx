import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { cerrarSesion } from "@/app/acciones";
import { conciliarPago } from "@/lib/mercadopago";
import { conciliarOrdenPaypal } from "@/lib/paypal";
import { cargarConfig } from "@/lib/pagos-config";
import { BotonPagar } from "../boton-pagar";
import { DatosDePago } from "../datos-pago";
import { Tarjeta } from "../tarjeta";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

const AVISOS: Record<string, { tono: string; texto: string }> = {
  ok: { tono: "bg-green-soft", texto: "Pago recibido. Tu cuota se marcará como pagada en cuanto el proveedor lo confirme." },
  pendiente: { tono: "bg-amber-soft text-amber", texto: "Tu pago está pendiente de confirmación. Te avisaremos al acreditarse." },
  error: { tono: "bg-red-soft text-red", texto: "No se pudo completar el pago. Puedes intentarlo de nuevo." },
  invalida: { tono: "bg-red-soft text-red", texto: "Esa cuota ya no está disponible para pago." },
  no_disponible: { tono: "bg-amber-soft text-amber", texto: "El pago en línea aún no está disponible." },
};

export default async function Perfil({
  searchParams,
}: {
  searchParams: Promise<{ pago?: string; payment_id?: string; proveedor?: string; token?: string }>;
}) {
  const { pago: pagoParam, payment_id, proveedor, token } = await searchParams;
  let pago = pagoParam;
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  // Al volver de PayPal se captura la orden aprobada y se aplica a la cuota
  // Al volver de Mercado Pago se concilia de inmediato, sin esperar el aviso en segundo plano
  if (payment_id && /^\d{1,20}$/.test(payment_id)) {
    const mp = await cargarConfig(condominioId, "mercadopago");
    if (mp) await conciliarPago(payment_id, condominioId, mp.cfg);
  }
  const pp = proveedor === "paypal" && token ? await cargarConfig(condominioId, "paypal") : null;
  if (pp && token) {
    const r = await conciliarOrdenPaypal(token, user.id, condominioId, pp);
    pago = !r.ok ? "error" : r.estado === "aprobado" ? "ok" : r.estado === "pendiente" ? "pendiente" : "error";
  }
  const aviso = pago ? AVISOS[pago] : undefined;
  const [{ data: perfil }, { data: cuotas }] = await Promise.all([
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    supabase.from("cuotas").select("*").eq("condominio_id", condominioId).eq("unidad", unidad ?? "").neq("estado", "cancelada").order("vence", { ascending: false }).limit(12),
  ]);

  return (
    <>
      {aviso && (
        <p role="status" className={`p-3 text-sm font-semibold ${aviso.tono}`}>
          {aviso.texto}
        </p>
      )}
      <Tarjeta titulo="Mi cuenta">
        <p className="font-extrabold">{perfil?.nombre}</p>
        <p className="text-sm text-mute">{user.email}</p>
        <p className="mt-1 text-sm">
          {condominio.nombre}
          {unidad ? ` · Unidad ${unidad}` : ""}
        </p>
      </Tarjeta>

      <Tarjeta titulo="Cómo pagar">
        <DatosDePago supabase={supabase} condominioId={condominioId} unidad={unidad} />
      </Tarjeta>

      <Tarjeta titulo="Estado de cuenta">
        {cuotas?.length ? (
          <ul className="space-y-2">
            {cuotas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-sm">
                <div>
                  <p className="font-semibold">{c.concepto}</p>
                  <p className="text-mute">
                    {fechaCorta(`${c.vence}T12:00:00`)}
                    {c.folio ? ` · ${c.folio}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-extrabold">{MXN.format(Number(c.monto) + Number(c.recargo))}</p>
                  {Number(c.recargo) > 0 && <p className="text-xs text-red">incluye recargo {MXN.format(Number(c.recargo))}</p>}
                  {Number(c.monto_pagado) > 0 && c.estado !== "pagada" && (
                    <p className="text-xs">pagado {MXN.format(Number(c.monto_pagado))} · saldo {MXN.format(Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado))}</p>
                  )}
                  <Etiqueta tono={c.estado === "pagada" ? "verde" : Number(c.monto_pagado) > 0 ? "azul" : "ambar"}>
                    {c.estado === "pagada" ? "pagada" : Number(c.monto_pagado) > 0 ? "parcial" : "pendiente"}
                  </Etiqueta>
                </div>
                {c.estado !== "pagada" && <div className="basis-full"><BotonPagar cuotaId={c.id} /></div>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">Sin cuotas registradas.</p>
        )}
      </Tarjeta>

      <div className="flex flex-col gap-3">
        <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface font-extrabold">
          Cambiar condominio
        </Link>
        <form action={cerrarSesion}>
          <button className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold">Cerrar sesión</button>
        </form>
      </div>
    </>
  );
}
