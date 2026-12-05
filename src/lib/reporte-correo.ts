import { escapar, URL_SITIO } from "@/lib/envio";
import { MESES } from "@/lib/finanzas";

const mxn = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

export type ResumenMensual = {
  mes: string;
  cobrado: number;
  otros_ingresos: number;
  gastos: number;
  gastos_pendientes: number;
  vencido: number;
  unidades_morosas: number;
  categorias: { nombre: string; monto: number }[];
  deudores: { unidad: string; propietario: string | null; saldo: number }[];
};

/** Correo mensual para la mesa directiva: cifras del mes, gastos por categoría y los mayores adeudos. */
export function plantillaReporteMensual(condominio: string, r: ResumenMensual) {
  const d = new Date(`${r.mes}T12:00:00`);
  const etiqueta = `${MESES[d.getMonth()]} ${d.getFullYear()}`;
  const ingresos = Number(r.cobrado) + Number(r.otros_ingresos);
  const flujo = ingresos - Number(r.gastos);
  const fila = (a: string, b: string, fuerte = false) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8${fuerte ? ";font-weight:bold" : ""}">${a}</td><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8;text-align:right${fuerte ? ";font-weight:bold" : ""}">${b}</td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:560px">
    <h2 style="margin:0 0 4px">${escapar(condominio)}</h2>
    <p style="margin:0 0 12px;color:#3b4660">Resumen de ${escapar(etiqueta)}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${fila("Cuotas cobradas", mxn(Number(r.cobrado)))}
      ${fila("Otros ingresos", mxn(Number(r.otros_ingresos)))}
      ${fila("Total de ingresos", mxn(ingresos), true)}
      ${fila("Gastos aprobados", mxn(Number(r.gastos)))}
      ${fila("Flujo del mes", mxn(flujo), true)}
    </table>
    <p style="margin:16px 0 4px"><strong>Cuotas vencidas por cobrar:</strong> ${mxn(Number(r.vencido))} en ${r.unidades_morosas} unidades.</p>
    ${r.gastos_pendientes > 0 ? `<p style="margin:4px 0;color:#7a4b00">Hay ${r.gastos_pendientes} gastos pendientes de aprobación del Presidente.</p>` : ""}
    ${r.categorias.length ? `<p style="margin:16px 0 4px"><strong>Gastos por categoría</strong></p><table style="width:100%;border-collapse:collapse;font-size:14px">${r.categorias.map((c) => fila(escapar(c.nombre), mxn(Number(c.monto)))).join("")}</table>` : ""}
    ${r.deudores.length ? `<p style="margin:16px 0 4px"><strong>Mayores adeudos vencidos</strong></p><table style="width:100%;border-collapse:collapse;font-size:14px">${r.deudores.map((x) => fila(`Unidad ${escapar(x.unidad)}${x.propietario ? ` · ${escapar(x.propietario)}` : ""}`, mxn(Number(x.saldo)))).join("")}</table>` : ""}
    <p style="margin-top:16px"><a href="${URL_SITIO}/login" style="color:#132c4b;font-weight:bold">Entrar a SAC Condomia</a> para ver el detalle y descargar el Excel.</p>
    <p style="font-size:12px;color:#3b4660">Correo automático de SAC Condomia, una solución de TGE Consulting. Contiene información confidencial del condominio.</p></div>`;
  return { asunto: `Resumen mensual · ${condominio} · ${etiqueta}`, html };
}
