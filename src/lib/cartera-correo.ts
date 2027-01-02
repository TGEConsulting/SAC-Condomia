import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cabeceraCorreo, urlLogo } from "@/lib/correo-marca";
import { enviarCorreo, escapar, URL_SITIO } from "@/lib/envio";
import { libroCartera, libroCarteraAnual } from "@/lib/excel-cartera";
import { mxn } from "@/lib/finanzas";
import { nombreMesLargo } from "@/lib/informe-residentes";
import { cargarMarca } from "@/lib/logo";
import { cargarRecuperacion, cargarRecuperacionAnual, type Recuperacion, type RecuperacionAnual } from "@/lib/recuperacion-cartera";

const diaMesAnio = (iso: string) => iso.split("-").reverse().join("/");
const casas = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;

function plantilla(o: { condominio: string; logoUrl: string | null; titulo: string; intro: string; filas: [string, number, boolean?][]; notas: string[]; ruta: string }) {
  return `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:600px">
    ${cabeceraCorreo(o.condominio, o.titulo, o.logoUrl)}
    <p>${o.intro}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">${o.filas
      .map(([a, b, fuerte]) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8${fuerte ? ";font-weight:bold" : ""}">${escapar(a)}</td><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8;text-align:right;white-space:nowrap${fuerte ? ";font-weight:bold" : ""}">${mxn(Math.abs(b))}</td></tr>`)
      .join("")}</table>
    ${o.notas.map((n) => `<p style="margin:12px 0 0">${escapar(n)}</p>`).join("")}
    <p style="margin-top:16px">El Excel adjunto trae el detalle por casa y por recibo. También puedes <a href="${URL_SITIO}${o.ruta}" style="color:#132c4b;font-weight:bold">verlo en Condomia</a> y guardarlo en PDF.</p>
    <p style="font-size:12px;color:#3b4660">Correo automático de SAC Condomia. Contiene nombres y adeudos: es para la administración, no para compartir con residentes.</p></div>`;
}

const ajustes = (r: { descuentos: number; sinRecibo: number; canceladas: number; porPlazo: number; recargosQuitados?: number; sinExplicar?: number; centavos?: number }): [string, number][] =>
  ([["− Descuentos por convenio", -r.descuentos], ["− Marcado como pagado sin recibo", -r.sinRecibo], ["− Cuotas canceladas", -r.canceladas], ["− Resto del fondo de reserva que aún no vence", -r.porPlazo], ["− Recargos quitados en los libros", -(r.recargosQuitados ?? 0)], ["− Diferencias sin recibo", -(r.sinExplicar ?? 0)], ["− Ajustes por centavos", -(r.centavos ?? 0)]] as [string, number][]).filter(([, n]) => n);

export function correoCartera(condominio: string, logoUrl: string | null, r: Recuperacion) {
  const periodo = nombreMesLargo(r.mes);
  return {
    asunto: `Recuperación de cartera · ${condominio} · ${periodo}`,
    html: plantilla({
      condominio,
      logoUrl,
      titulo: `Recuperación de cartera · ${periodo}`,
      intro: `Cierre al <strong>${diaMesAnio(r.corte)}</strong>.${r.porcentaje === null ? " El mes empezó sin cartera vencida." : ` Se recuperó el <strong>${r.porcentaje.toFixed(1)} %</strong> de lo que estaba vencido al iniciar el mes.`}`,
      filas: [["Vencido al iniciar el mes", r.inicio, true], ["+ Vencido nuevo", r.nuevo], ["− Recuperado", -r.recuperado], ...ajustes(r), ["Vencido al cierre", r.cierre, true]],
      notas: [`${casas(r.casasCierre)} con adeudo al cierre; ${r.casasDosOMas} con dos o más cuotas ordinarias, o una extraordinaria.`],
      ruta: `/admin/reportes/cartera?mes=${r.mes}`,
    }),
  };
}

export function correoCarteraAnual(condominio: string, logoUrl: string | null, r: RecuperacionAnual) {
  return {
    asunto: `Recuperación de cartera anual ${r.anio} · ${condominio}`,
    html: plantilla({
      condominio,
      logoUrl,
      titulo: `Recuperación de cartera · Anual ${r.anio}`,
      intro: `Cierre al <strong>${diaMesAnio(r.corte)}</strong>.${r.porcentaje === null ? "" : ` Se recuperó el <strong>${r.porcentaje.toFixed(1)} %</strong> de todo lo que estuvo vencido en el periodo.`}`,
      filas: [[`Vencido al iniciar ${nombreMesLargo(r.desde)}`, r.inicio, true], ["+ Vencido nuevo", r.nuevo], ["− Recuperado", -r.recuperado], ...ajustes(r), ["Vencido al cierre del año", r.cierre, true]],
      notas: [`${casas(r.casasCierre)} con adeudo al cierre.`, ...(r.historico ? [`El reporte empieza en ${nombreMesLargo(r.desde)}. De ${nombreMesLargo(r.historico.desde)} a ${nombreMesLargo(r.historico.hasta)} las cifras salen de los cortes de morosidad de esos meses.`] : r.completo ? [] : [`El reporte empieza en ${nombreMesLargo(r.desde)}, el primer mes completo de cobranza en Condomia.`])],
      ruta: `/admin/reportes/cartera/anual?anio=${r.anio}`,
    }),
  };
}

type Destino = { condominioId: string; nombre: string; logoRuta: string | null; destinatarios: string[] };

/**
 * Prepara y envía el reporte (mensual: el último mes terminado; anual: el último año terminado) con su Excel, sin sesión.
 * La columna de control se marca antes de enviar, para no repetirlo si el cron se invoca dos veces, y se suelta si no salió ningún correo.
 */
export async function enviarCartera(db: SupabaseClient, d: Destino, cual: "mensual" | "anual", enviados: { mes: string | null; anio: number | null }) {
  const nada = { correos: 0, fallidos: 0 };
  const logoUrl = urlLogo(db, d.logoRuta);
  let correo: { asunto: string; html: string }, libro: () => Promise<Buffer>, archivo: string, columna: string, valor: string | number, anterior: string | number | null;
  const marca = await cargarMarca({ nombre: d.nombre, logo_url: logoUrl });
  if (cual === "mensual") {
    const r = await cargarRecuperacion(db, d.condominioId, null, "servicio");
    if (!r || r.enCurso) return nada;
    [correo, libro, archivo, columna, valor, anterior] = [correoCartera(d.nombre, logoUrl, r), () => libroCartera(r, marca), `Recuperación de cartera ${d.nombre} ${r.mes}.xlsx`, "cartera_mes_enviado", `${r.mes}-01`, enviados.mes];
  } else {
    const r = await cargarRecuperacionAnual(db, d.condominioId, null, "servicio");
    if (!r || r.enCurso) return nada;
    [correo, libro, archivo, columna, valor, anterior] = [correoCarteraAnual(d.nombre, logoUrl, r), () => libroCarteraAnual(r, marca), `Recuperación de cartera anual ${d.nombre} ${r.anio}.xlsx`, "cartera_anio_enviado", Number(r.anio), enviados.anio];
  }
  if (anterior !== null && anterior >= valor) return nada;
  const content = (await libro()).toString("base64");

  const { data: reclamado, error } = await db.from("reportes_config").update({ [columna]: valor }).eq("condominio_id", d.condominioId).or(`${columna}.is.null,${columna}.lt.${valor}`).select("condominio_id");
  if (error) throw new Error(error.message);
  if (!reclamado?.length) return nada;

  const c = { ...nada };
  for (const para of d.destinatarios) {
    const res = await enviarCorreo([para], correo.asunto, correo.html, [{ filename: archivo, content }]);
    if (res.ok) c.correos++;
    else c.fallidos++;
    await new Promise((ok) => setTimeout(ok, 600)); // el servicio de correo limita los envíos por segundo
  }
  if (!c.correos) await db.from("reportes_config").update({ [columna]: anterior }).eq("condominio_id", d.condominioId);
  return c;
}
