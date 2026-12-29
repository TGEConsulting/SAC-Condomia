// Se carga antes de Next (NODE_OPTIONS=--import): contesta en lugar de Resend y anota cada correo. Con CORREO_FALLA=1 contesta error.
import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
globalThis.fetch = async (url, opc) => {
  if (!String(url?.url ?? url).includes("api.resend.com")) return real(url, opc);
  if (process.env.CORREO_FALLA) return new Response("{}", { status: 500 });
  appendFileSync(process.env.BITACORA_CORREO, `${opc.body}\n`);
  return Response.json({ id: "inventado" });
};
