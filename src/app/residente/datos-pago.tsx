import type { SupabaseClient } from "@supabase/supabase-js";

type Cuenta = { cuenta: string; banco: string | null; titular: string | null; clabe: string | null };

/** Instrucciones para pagar por transferencia. Todos los pagos los captura el administrador al recibir el depósito. */
export async function DatosDePago({ supabase, condominioId, unidad }: { supabase: SupabaseClient; condominioId: string; unidad: string | null }) {
  const { data } = await supabase.rpc("datos_para_pago", { p_condominio: condominioId });
  const cuentas = ((data ?? []) as Cuenta[]).filter((c) => c.clabe);
  if (!cuentas.length)
    return <p className="mt-2 text-sm text-mute">Consulta con tu administrador cómo pagar. Él registra tu pago y emite el folio.</p>;
  return (
    <div className="mt-3 space-y-2 border-t-2 border-navy pt-3 text-sm">
      <p className="font-extrabold">Paga por transferencia</p>
      {cuentas.map((c) => (
        <p key={c.cuenta}>
          {c.titular && <span className="block">{c.titular}</span>}
          {c.banco && <span className="block text-mute">{c.banco}</span>}
          <span className="block">
            CLABE: <span className="font-extrabold tracking-wide">{c.clabe}</span>
          </span>
        </p>
      ))}
      <p className="text-mute">
        En el concepto escribe «Unidad {unidad ?? ""}». Tu administrador registra el pago al recibirlo y emite tu folio.
      </p>
    </div>
  );
}
