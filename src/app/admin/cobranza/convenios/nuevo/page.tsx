import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { type OpcionesConvenio } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";
import { Desglose, filasAdeudo } from "@/app/convenio-vista";
import { Aviso, botonPrimario, campo, Titulo } from "../../../ui";
import { FormularioCaptura } from "./formulario";

export const metadata = { title: "Capturar convenio de pago · Administración" };

type Fila = { unidad: string; propietario: string | null; moroso: boolean; fondo_desde: string | null };

/** Para casas sin cuenta y para acuerdos que ya existen en papel. */
export default async function CapturarConvenio({ searchParams }: { searchParams: Promise<{ unidad?: string; ok?: string; error?: string }> }) {
  const { unidad, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const casas = (data ?? []) as Fila[];
  const casa = casas.find((c) => c.unidad === unidad);
  const [{ data: opciones }, { data: contacto }] = casa
    ? await Promise.all([
        supabase.rpc("convenio_opciones_admin", { p_condominio: condominioId, p_unidad: casa.unidad }),
        supabase.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condominioId).eq("unidad", casa.unidad).eq("tipo", "propietario").order("creado_en").limit(1).maybeSingle(),
      ])
    : [{ data: null }, { data: null }];
  const o = opciones as OpcionesConvenio | null;
  return (
    <>
      <Titulo>Capturar convenio</Titulo>
      <Aviso ok={ok} error={error} />
      <div className="max-w-2xl space-y-4">
        <p className="text-sm text-mute">Para una casa sin cuenta en Condomia, o para un acuerdo que ya está en papel. Después de capturarlo se imprime, lo firma el propietario, se sube el papel y lo autoriza el Presidente.</p>
        <form className="flex flex-wrap items-end gap-3 border-2 border-navy bg-surface p-4">
          <label className="block min-w-56 flex-1 text-sm font-semibold">
            Casa con adeudo
            <select name="unidad" defaultValue={casa?.unidad ?? ""} required className={campo}>
              <option value="" disabled>Elige una casa</option>
              {casas.map((c) => (
                <option key={c.unidad} value={c.unidad}>{c.unidad}{c.propietario ? ` · ${c.propietario}` : ""}</option>
              ))}
            </select>
          </label>
          <button className={botonPrimario}>Ver adeudo</button>
        </form>
        {casa && o && (
          <section className="border-2 border-navy bg-surface p-4">
            <h2 className="mb-3 text-lg">Casa {casa.unidad}</h2>
            <Desglose filas={[...filasAdeudo(o), ["Cuotas vencidas", o.vencidas]]} total={["Total", mxn(o.adeudo)]} />
            {o.impedimento ? (
              <p className="mt-3 rounded-lg border border-line bg-amber-soft p-3 text-sm">
                {o.impedimento} <Link href="/admin/cobranza/convenios" className="font-semibold underline">Ver convenios</Link>
              </p>
            ) : (
              <FormularioCaptura unidad={casa.unidad} o={o} propietario={(contacto?.nombre as string | undefined) ?? casa.propietario ?? ""} correo={(contacto?.correo as string | undefined) ?? ""} />
            )}
          </section>
        )}
      </div>
    </>
  );
}
