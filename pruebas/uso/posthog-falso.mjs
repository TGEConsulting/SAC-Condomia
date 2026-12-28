// Se carga antes de Next (NODE_OPTIONS=--import): contesta en lugar de PostHog con cifras inventadas y anota cada consulta.
// Comprueba además que la llave secreta solo viaje en el encabezado y a la dirección de la Unión Europea.
import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
const DIA = 86400000;
globalThis.fetch = async (url, opc) => {
  const u = String(url?.url ?? url);
  if (!u.includes("posthog.com")) return real(url, opc);
  const { query } = JSON.parse(opc.body);
  appendFileSync(process.env.BITACORA_POSTHOG, `${JSON.stringify({ u, llave: opc.headers.authorization, sql: query.query })}\n`);
  if (process.env.POSTHOG_API_KEY === "phx_mala") return new Response("{}", { status: 401 });
  const s = query.query;
  const results = s.includes("uniq(") ? [["residentes", 61, 1240, 1105], ["administracion", 3, 402, 160], ["vigilancia", 2, 655, 655], ["intruso", 9, 9, 9]]
    : s.includes("as dia") ? Array.from({ length: 31 }, (_, i) => [new Date(Date.parse(`${/'(\d{4}-\d\d)-01/.exec(s)[1]}-01`) + i * DIA).toISOString().slice(0, 10), 40 + ((i * 37) % 61)])
      : [["residentes", "/residente", 520], ["residentes", "/residente/visitas", 310], ["residentes", "/residente/interfon/:x", 188], ["residentes", "/residente/aviso", 122], ["residentes", "/residente/notificaciones", 100],
        ["administracion", "/admin", 180], ["administracion", "/admin/cobranza", 122], ["administracion", "/admin/gastos", 100], ["vigilancia", "/vigilante/visitas", 400], ["vigilancia", "/vigilante/paquetes", 255], ["residentes", "/pase/INVENTADA", 7]];
  return Response.json({ results });
};
