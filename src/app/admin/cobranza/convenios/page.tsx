import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { ABIERTOS, fechaPago, etiquetaDe, type Convenio } from "@/lib/convenios";
import { BotonEnvio, BuscadorTabla } from "../../componentes";
import { guardarReglasConvenio } from "../../convenios-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, Datos, Etiqueta, Titulo } from "../../ui";
import { FilaCorta } from "@/app/renglon";
import { celda, Tabla } from "../../ui";

export const metadata = { title: "Convenios de pago · Administración" };

type Reglas = { convenio_max_pagos: number; convenio_dias_espera: number; convenio_cuotas_revision: number; convenio_meses_renovar: number; convenio_marca_hasta: string | null };

const VISTAS: [string, string, (c: Convenio) => boolean][] = [
  ["abiertos", "Abiertos", (c) => ABIERTOS.includes(c.estado)],
  ["incumplidos", "Sin cumplir", (c) => c.situacion === "incumplido" || c.situacion === "vencido"],
  ["cerrados", "Cerrados", (c) => ["cumplido", "rechazado", "cancelado"].includes(c.estado)],
];
// Primero lo que pide una decisión o una llamada
const ORDEN = ["solicitado", "vencido", "atrasado", "en_revision", "por_primer_pago", "contrapropuesta", "al_corriente"];

function detalle(c: Convenio) {
  if (c.situacion === "solicitado") return `${c.num_pagos} pagos de ${mxn(c.pagos[0].monto)}${c.origen === "administracion" && !c.papel_ruta ? " · falta el papel firmado" : ""}`;
  if (c.situacion === "contrapropuesta") return `Se le propusieron ${c.prop_num_pagos} pagos`;
  if (c.situacion === "por_primer_pago") return `Primer pago: ${fechaPago(c.pagos[0].vence)}`;
  if (c.situacion === "atrasado") return `${c.pagos_hechos} de ${c.num_pagos} · hasta el ${fechaPago(c.limite!)}`;
  if (c.situacion === "cumplido") return `Terminó el ${fechaCorta(c.cumplido_en!)}`;
  if (c.situacion === "rechazado" || c.situacion === "cancelado" || c.situacion === "incumplido") return c.motivo ?? "";
  return `${c.pagos_hechos} de ${c.num_pagos} pagos`;
}

export default async function Convenios({ searchParams }: { searchParams: Promise<{ ver?: string; ok?: string; error?: string }> }) {
  const { ver, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data }, { data: r }, { data: marcadas }] = await Promise.all([
    supabase.rpc("convenios_lista", { p_condominio: condominioId }),
    supabase.from("cobranza_reglas").select("convenio_max_pagos, convenio_dias_espera, convenio_cuotas_revision, convenio_meses_renovar, convenio_marca_hasta").eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).or("convenio_pago.eq.true,convenio_fondo.eq.true"),
  ]);
  const todos = (data ?? []) as Convenio[];
  const reglas = r as Reglas | null;
  const vista = VISTAS.find(([k]) => k === ver) ?? VISTAS[0];
  const lista = todos.filter(vista[2]).sort((a, b) => ORDEN.indexOf(a.situacion) - ORDEN.indexOf(b.situacion) || a.unidad.localeCompare(b.unidad, "es", { numeric: true }));
  const vigentes = todos.filter((c) => c.estado === "autorizado");

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Convenios de pago</Titulo>
        <Link href="/admin/cobranza/convenios/nuevo" className={botonSecundario}>Capturar convenio</Link>
      </div>
      <Aviso ok={ok} error={error} />
      <Datos
        className="sm:grid-cols-3"
        datos={[
          ["Por autorizar", todos.filter((c) => c.estado === "solicitado").length],
          ["Vigentes", vigentes.length],
          ["Por cobrar en convenios", mxn(vigentes.reduce((s, c) => s + c.falta, 0))],
        ]}
      />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Estado">
        {VISTAS.map(([k, t, f]) => (
          <Link key={k} href={k === "abiertos" ? "/admin/cobranza/convenios" : `/admin/cobranza/convenios?ver=${k}`} aria-current={k === vista[0] ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${k === vista[0] ? "bg-green text-tinta-fija" : "bg-surface"}`}>
            {t} ({todos.filter(f).length})
          </Link>
        ))}
      </nav>
      {lista.length > 8 && <BuscadorTabla tabla="tabla-convenios" placeholder="Buscar casa o propietario…" />}
      <div id="tabla-convenios">
        <Tabla columnas={["Casa", "Propietario", "Estado", "Avance", "Adeudo", "Falta", ""]} vacio={vista[0] === "abiertos" ? "No hay convenios abiertos." : "Ninguno por ahora."}>
          {lista.map((c) => {
            const s = etiquetaDe(c);
            return (
              <tr key={c.id}>
                <FilaCorta titulo={`Casa ${c.unidad}`} detalle={detalle(c)} valor={mxn(c.estado === "autorizado" ? c.falta : c.adeudo)} estado={<Etiqueta tono={s.tono}>{s.texto}</Etiqueta>} />
                <td className={`${celda} font-extrabold`}>{c.unidad}</td>
                <td className={celda}>{c.propietario ?? "Sin nombre"}</td>
                <td className={celda}><Etiqueta tono={s.tono}>{s.texto}</Etiqueta></td>
                <td className={celda}>{detalle(c)}</td>
                <td className={`${celda} tabular-nums`}>{mxn(c.adeudo)}</td>
                <td className={`${celda} tabular-nums`}>{mxn(c.falta)}</td>
                <td className={celda}>
                  <Link href={`/admin/cobranza/convenios/${c.id}`} className={botonSecundario}>{c.estado === "solicitado" && c.resuelvo_como ? "Revisar" : "Ver"}</Link>
                </td>
              </tr>
            );
          })}
        </Tabla>
      </div>

      <details className="mt-6 max-w-4xl border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Reglas de los convenios</span></summary>
        <form action={guardarReglasConvenio} className="space-y-3 border-t border-line p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Numero nombre="max" min={2} max={36} valor={reglas?.convenio_max_pagos ?? 8} ayuda="Más pagos solo con un acuerdo de Asamblea.">Pagos mensuales como máximo</Numero>
            <Numero nombre="espera" min={0} max={30} valor={reglas?.convenio_dias_espera ?? 5} ayuda="Días naturales después de cada fecha, antes de que regrese el bloqueo. Los convenios ya firmados no cambian.">Días de espera</Numero>
            <Numero nombre="revision" min={1} max={60} valor={reglas?.convenio_cuotas_revision ?? 6} ayuda="Desde este número, para autorizar se escribe quién confirmó por la parte legal.">Cuotas vencidas que piden revisión legal</Numero>
            <Numero nombre="renovar" min={0} max={60} valor={reglas?.convenio_meses_renovar ?? 12} ayuda="Después de un incumplimiento, solo un convenio nuevo en este tiempo.">Meses para pedir otro convenio</Numero>
            <label className="block text-sm font-semibold">
              Último día de la marca manual
              <input name="marca_hasta" type="date" defaultValue={reglas?.convenio_marca_hasta ?? ""} className={campo} />
              <span className="mt-1 block text-xs font-normal text-mute">
                {marcadas?.length ?? 0} casas tienen la casilla de convenio en Unidades bloqueadas. Después de ese día la casilla ya no las libera y solo cuenta un convenio con montos y fechas. Vacío: la casilla sigue valiendo.
              </span>
            </label>
          </div>
          <BotonEnvio className={botonPrimario}>Guardar reglas</BotonEnvio>
        </form>
      </details>
    </>
  );
}

function Numero({ nombre, min, max, valor, ayuda, children }: { nombre: string; min: number; max: number; valor: number; ayuda: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold">
      {children}
      <input name={nombre} type="number" min={min} max={max} step={1} required defaultValue={valor} className={campo} />
      <span className="mt-1 block text-xs font-normal text-mute">{ayuda}</span>
    </label>
  );
}
