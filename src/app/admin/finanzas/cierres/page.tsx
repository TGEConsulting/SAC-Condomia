import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { MESES } from "@/lib/finanzas";
import { cerrarPeriodo, reabrirPeriodo } from "../../cierres-acciones";
import { BotonConfirmar } from "../../componentes";
import { Aviso, campo, Etiqueta, Titulo } from "../../ui";

export const metadata = { title: "Cierre de periodos · Administración" };

export default async function Cierres({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("periodos_cerrados").select("periodo, cerrado_en").eq("condominio_id", condominioId);
  const cerrados = new Map((data ?? []).map((p) => [String(p.periodo), p.cerrado_en as string]));

  // Meses ya terminados: desde el mes pasado hacia atrás, 24 meses
  const hoy = hoyISO();
  let a = Number(hoy.slice(0, 4));
  let m = Number(hoy.slice(5, 7)) - 1;
  const meses: { clave: string; etiqueta: string }[] = [];
  for (let i = 0; i < 24; i++) {
    if (m === 0) {
      m = 12;
      a -= 1;
    }
    meses.push({ clave: `${a}-${String(m).padStart(2, "0")}-01`, etiqueta: `${MESES[m - 1]} ${a}` });
    m -= 1;
  }

  return (
    <>
      <Link href="/admin/finanzas" className="inline-flex min-h-11 items-center text-sm underline">
        ← Finanzas
      </Link>
      <Titulo>Cierre de periodos</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Cuando un mes ya está revisado y conciliado, ciérralo: nadie podrá registrar, editar ni eliminar pagos, gastos, ingresos o traspasos con fecha de ese mes, y sus cifras quedan fijas en los reportes. Para corregir algo hay que reabrirlo indicando el motivo, y queda anotado en la bitácora de cambios.
      </p>
      <ul className="max-w-3xl space-y-2">
        {meses.map(({ clave, etiqueta }) => {
          const cierre = cerrados.get(clave);
          return (
            <li key={clave} className="flex flex-wrap items-center justify-between gap-3 border-2 border-navy bg-surface p-3">
              <div className="flex items-center gap-3">
                <span className="w-32 font-extrabold capitalize">{etiqueta}</span>
                {cierre ? <Etiqueta tono="verde">Cerrado</Etiqueta> : <Etiqueta tono="ambar">Abierto</Etiqueta>}
              </div>
              {cierre ? (
                <form action={reabrirPeriodo.bind(null, clave)} className="flex flex-wrap items-center gap-2">
                  <input name="motivo" required minLength={5} placeholder="Motivo para reabrir" aria-label={`Motivo para reabrir ${etiqueta}`} className={`${campo} !mt-0 max-w-64`} />
                  <BotonConfirmar className="min-h-11 border-2 border-navy px-4 font-extrabold" mensaje={`¿Reabrir ${etiqueta}? Quedará anotado en la bitácora.`}>
                    Reabrir
                  </BotonConfirmar>
                </form>
              ) : (
                <form action={cerrarPeriodo.bind(null, clave)}>
                  <BotonConfirmar className="min-h-11 border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija" mensaje={`¿Cerrar ${etiqueta}? Ya no se podrán registrar ni cambiar pagos, gastos ni ingresos de ese mes hasta reabrirlo.`}>
                    Cerrar mes
                  </BotonConfirmar>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
