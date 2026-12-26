import { cabeceraCorreo } from "@/lib/correo-marca";
import { escapar, URL_SITIO } from "@/lib/envio";

const mxn = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

export type FilaEstado = { concepto: string; tipo?: string | null; vence: string; saldo: number; vencida: boolean };

/** Correo con el estado de cuenta de una unidad: cuotas abiertas, total y datos para pagar. */
export function plantillaEstadoCuenta(o: {
  condominio: string;
  logoUrl?: string | null;
  unidad: string;
  nombre: string;
  periodo: string;
  filas: FilaEstado[];
  pago: { banco: string | null; titular: string | null; clabe: string } | null;
}) {
  const total = o.filas.reduce((s, f) => s + f.saldo, 0);
  const vencido = o.filas.filter((f) => f.vencida).reduce((s, f) => s + f.saldo, 0);
  const filas = o.filas
    .map(
      (f) =>
        `<tr><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8">${escapar(f.concepto)}</td><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8;white-space:nowrap">${fecha(f.vence)}${f.vencida ? ' <span style="color:#a1260f;font-weight:bold">vencida</span>' : ""}</td><td style="padding:6px 8px;border-bottom:1px solid #e1e3e8;text-align:right;white-space:nowrap">${mxn(f.saldo)}</td></tr>`,
    )
    .join("");
  const pago = o.pago
    ? `<p style="margin:16px 0 4px"><strong>Para pagar</strong>, transfiere a:</p><p style="margin:0">${o.pago.titular ? `${escapar(o.pago.titular)}<br>` : ""}${o.pago.banco ? `${escapar(o.pago.banco)}<br>` : ""}CLABE: <strong>${escapar(o.pago.clabe)}</strong><br>Concepto: Unidad ${escapar(o.unidad)}</p><p style="font-size:12px;color:#3b4660">Después avisa tu pago en ${URL_SITIO} (Perfil → Avisar mi pago) o responde a la administración con tu comprobante.</p>`
    : "";
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:600px">
    ${cabeceraCorreo(o.condominio, `Estado de cuenta · Unidad ${o.unidad} · ${o.periodo}`, o.logoUrl)}
    <p>Hola ${escapar(o.nombre)}, este es el resumen de tus cuotas pendientes.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#132c4b;color:#ffffff;text-align:left"><th style="padding:6px 8px">Concepto</th><th style="padding:6px 8px">Vence</th><th style="padding:6px 8px;text-align:right">Saldo</th></tr></thead><tbody>${filas}</tbody></table>
    <p style="font-size:16px;margin:12px 0 0"><strong>Total por pagar: ${mxn(total)}</strong>${vencido > 0 ? ` <span style="color:#a1260f">(vencido: ${mxn(vencido)})</span>` : ""}</p>
    ${pago}
    <p style="font-size:12px;color:#3b4660;margin-top:16px">Si ya realizaste el pago, ignora este mensaje. Enviado por SAC Condomia.</p></div>`;
  return { asunto: `Estado de cuenta · ${o.condominio} · Unidad ${o.unidad}`, html };
}
