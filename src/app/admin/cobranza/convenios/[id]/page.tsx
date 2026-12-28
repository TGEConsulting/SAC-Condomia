import { Enlace as Link } from "@/app/enlace";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { cargarConvenio, fechaPago } from "@/lib/convenios";
import { DecisionConvenio, OtrasAcciones } from "@/app/convenio-decision";
import { AvanceConvenio, CalendarioConvenio, Desglose, EstadoConvenio, FaltaConvenio, filasAdeudo } from "@/app/convenio-vista";
import { BotonEnvio } from "../../../componentes";
import { subirPapelConvenio } from "../../../convenios-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, Titulo } from "../../../ui";

export const metadata = { title: "Convenio de pago · Administración" };

const CAJA = "border-2 border-navy bg-surface p-4 sm:p-5";

export default async function DetalleConvenio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, { ok, error }] = await Promise.all([params, searchParams]);
  const { supabase, condominioId } = await contextoAdmin();
  const [c, { data: r }] = await Promise.all([cargarConvenio(supabase, id), supabase.rpc("convenio_reglas", { p_condominio: condominioId })]);
  if (!c) notFound();
  const reglas = r as { max: number; revision: number };
  const { data: papel } = c.papel_ruta ? await supabase.storage.from("evidencias").createSignedUrl(c.papel_ruta, 3600) : { data: null };
  const pendiente = c.estado === "solicitado";

  return (
    <>
      <Titulo>Convenio de la casa {c.unidad}</Titulo>
      <Aviso ok={ok} error={error} />
      <div className="mb-4 max-w-5xl"><EstadoConvenio c={c} /></div>
      <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className={CAJA}>
            <h2 className="text-lg">{c.propietario ?? "Sin nombre"}</h2>
            <p className="mb-3 text-sm text-mute">
              {c.origen === "residente" ? `Lo pidió desde su cuenta el ${fechaCorta(c.creado_en)}` : `Lo capturó Administración el ${fechaCorta(c.creado_en)}`}
              {c.correo ? ` · ${c.correo}` : " · sin correo: no recibe avisos"}
            </p>
            <Desglose
              filas={[
                ...filasAdeudo({ cuotas: c.adeudo_cuotas, recargos: c.adeudo_recargos, fondo: c.adeudo_fondo }),
                ["Cuotas vencidas", c.cuotas_vencidas],
                ["Convenios anteriores", c.anteriores ? `${c.anteriores}${c.incumplidos ? `, ${c.incumplidos} sin cumplir` : ""}` : "Ninguno"],
                [pendiente ? "Propone" : "Plan", c.dia_pago ? `${c.num_pagos} pagos de ${mxn(c.pagos[0].monto)}` : `${c.num_pagos} pagos, según su calendario`],
                ["Primero", fechaPago(c.pagos[0].vence)],
                ["Último", fechaPago(c.pagos.at(-1)!.vence)],
              ]}
              total={[pendiente ? "Debe" : "Debía al firmar", mxn(c.adeudo)]}
            />
            {(c.revision_legal || c.acuerdo_asamblea || c.autoriza) && (
              <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                {c.autoriza && c.resuelto_en && <p>{c.estado === "rechazado" ? "Lo rechazó" : c.estado === "contrapropuesta" ? "Lo propuso" : "Lo autorizó"} {c.autoriza}, {c.autorizado_como}, el {fechaHora(c.resuelto_en)}.</p>}
                {c.revision_legal && <p>Revisión legal: {c.revision_legal}</p>}
                {c.acuerdo_asamblea && <p>Acuerdo de Asamblea: {c.acuerdo_asamblea}</p>}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`/admin/cobranza/convenios/${c.id}/pdf`} target="_blank" rel="noreferrer" className={botonSecundario}>{c.origen === "administracion" && !c.papel_ruta ? "Imprimir para firmar (PDF)" : "Ver convenio (PDF)"}</a>
              {papel?.signedUrl && <a href={papel.signedUrl} target="_blank" rel="noreferrer" className={botonSecundario}>Ver papel firmado</a>}
              <Link href={`/admin/cobranza/unidad/${encodeURIComponent(c.unidad)}`} className={botonSecundario}>Ver cuotas</Link>
            </div>
          </section>
          {pendiente && c.origen === "administracion" && (
            <form action={subirPapelConvenio.bind(null, c.id)} className={`${CAJA} space-y-3`}>
              <h2 className="text-lg">Papel firmado</h2>
              <label className="block text-sm font-semibold">
                {c.papel_ruta ? "Cambiar el archivo" : "Foto o PDF, hasta 4 MB"}
                <input name="papel" type="file" required accept="application/pdf,image/jpeg,image/png" className={`${campo} py-2`} />
              </label>
              <BotonEnvio className={c.papel_ruta ? botonSecundario : botonPrimario} pendiente="Subiendo…">Subir papel firmado</BotonEnvio>
            </form>
          )}
        </div>
        <div className="space-y-4">
          {pendiente && c.resuelvo_como && (
            <section className={CAJA}>
              <h2 className="mb-3 text-lg">Tu decisión</h2>
              <DecisionConvenio c={c} regreso="/admin/cobranza/convenios" hoy={hoyISO()} max={reglas.max} revision={reglas.revision} />
            </section>
          )}
          {["autorizado", "incumplido", "cumplido"].includes(c.estado) && (
            <section className={`${CAJA} space-y-4`}>
              <h2 className="text-lg">Cómo va</h2>
              <AvanceConvenio c={c} />
              {c.estado !== "cumplido" && <FaltaConvenio c={c} />}
              <CalendarioConvenio c={c} />
            </section>
          )}
          <OtrasAcciones c={c} regreso="/admin/cobranza/convenios" administra />
        </div>
      </div>
    </>
  );
}
