// Resend de mentira: node --import. Guarda cada correo en RESEND_BITACORA y no sale nada a internet.
import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
globalThis.fetch = async (url, op) => {
  const u = String(url?.url ?? url);
  if (u.startsWith("https://api.resend.com/")) {
    const m = JSON.parse(op.body);
    appendFileSync(process.env.RESEND_BITACORA, JSON.stringify({ to: m.to, subject: m.subject, html: m.html }) + "\n");
    return new Response("{}", { status: m.to[0].startsWith("casa7@") ? 429 : 200 });
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(u)) throw new Error("Prueba sin internet: " + u);
  return real(url, op);
};
