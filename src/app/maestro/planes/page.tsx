import { createClient } from "@/lib/supabase/server";
import { BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, campo } from "@/app/admin/ui";
import { guardarPlan, guardarPrecioMercado } from "../acciones";
import { PLANES_CONDOMINIO } from "@/lib/modulos";

type Plan = {
  id: string;
  nombre: string;
  clave: string | null;
  precio_mensual: number | null;
  precio_anual: number | null;
  nota: string;
  puntos: string[];
  destacado: boolean;
  activo: boolean;
  orden: number;
};

function FormularioPlan({ plan }: { plan?: Plan }) {
  return (
    <form
      action={guardarPlan.bind(null, plan?.id ?? null)}
      className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-2"
    >
      <h3 className="text-xl md:col-span-2">{plan ? plan.nombre : "Nuevo plan"}</h3>
      <label className="block text-sm font-semibold">
        Nombre
        <input name="nombre" required defaultValue={plan?.nombre} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Precio mensual (MXN). Vacío = «a la medida»
        <input name="precio" type="number" min={0} step="0.01" defaultValue={plan?.precio_mensual ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Precio anual (MXN, sin IVA). Vacío = sin pago anual
        <input name="precio_anual" type="number" min={0} step="0.01" defaultValue={plan?.precio_anual ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Paquete de módulos que se cobra con este precio
        <select name="clave" defaultValue={plan?.clave ?? ""} className={campo}>
          <option value="">Ninguno (solo se muestra en la landing)</option>
          {PLANES_CONDOMINIO.map((k) => (
            <option key={k} value={k} className="capitalize">
              {k}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Nota bajo el precio
        <input name="nota" defaultValue={plan?.nota} placeholder="MXN al mes + IVA" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Orden
        <input name="orden" type="number" defaultValue={plan?.orden ?? 0} className={campo} />
      </label>
      <label className="block text-sm font-semibold md:col-span-2">
        Qué incluye (una línea por punto)
        <textarea name="puntos" rows={4} defaultValue={plan?.puntos.join("\n")} className={`${campo} py-2`} />
      </label>
      <div className="flex flex-wrap items-center gap-6 md:col-span-2">
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="destacado" defaultChecked={plan?.destacado} className="size-5 accent-[#8cc56f]" />
          Destacado
        </label>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="activo" defaultChecked={plan?.activo ?? true} className="size-5 accent-[#8cc56f]" />
          Visible en la landing
        </label>
        <BotonEnvio className={`${botonPrimario} ml-auto`}>Guardar</BotonEnvio>
      </div>
    </form>
  );
}

export default async function Planes({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("planes").select("*").order("orden");
  const { data: mercado } = await supabase.from("mercado_config").select("precio_mensual, nota").maybeSingle();
  return (
    <div className="space-y-6">
      <Aviso ok={ok} error={error} />
      <h2 className="sr-only">Planes</h2>
      <p className="text-sm text-mute">
        Los cambios se reflejan de inmediato en la landing. En un plan ligado a un paquete, el precio mensual y el anual son lo que se cobra por la suscripción (más IVA); si los cambias, las suscripciones de ese paquete se cobran con el nuevo precio desde su siguiente periodo.
      </p>
      {(data as Plan[] | null)?.map((p) => <FormularioPlan key={p.id} plan={p} />)}
      <FormularioPlan />
      <form action={guardarPrecioMercado} className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-2">
        <h3 className="text-xl md:col-span-2">Mercado vecinal: suscripción para publicar</h3>
        <p className="text-sm text-mute md:col-span-2">
          Lo paga cada vecino vendedor (no el condominio) para poder publicar sus productos. Se cobra cada mes con Stripe, más IVA. Vacío = «Precio por definir»: los vendedores ven ese texto y aún no pueden pagar. Si lo cambias, las suscripciones vivas se cobran con el nuevo precio desde su siguiente mes. El módulo se enciende por condominio en su ficha.
        </p>
        <label className="block text-sm font-semibold">
          Precio mensual por vendedor (MXN, sin IVA). Vacío = por definir
          <input name="precio" type="number" min={0.01} step="0.01" defaultValue={mercado?.precio_mensual ?? ""} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Nota interna
          <input name="nota" maxLength={200} defaultValue={mercado?.nota ?? ""} className={campo} />
        </label>
        <div className="md:col-span-2">
          <BotonEnvio className={`${botonPrimario} ml-auto block`}>Guardar precio del Mercado vecinal</BotonEnvio>
        </div>
      </form>
    </div>
  );
}
