// Junta en un solo puerto Supabase Auth de verdad (/auth/v1) y la base simulada de pruebas/voz/puente.mjs (lo demás). Solo para pruebas.
import http from "node:http";
const [entrada, auth, base] = [54321, 9999, Number(process.env.PUENTE_PUERTO ?? 54322)];
http.createServer((q, r) => {
  const cors = { "access-control-allow-origin": q.headers.origin ?? "*", "access-control-allow-headers": q.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*" };
  const deAuth = q.url.startsWith("/auth/v1");
  if (q.method === "OPTIONS") { r.writeHead(200, cors); return r.end(); }
  const salida = http.request({ host: "127.0.0.1", port: deAuth ? auth : base, path: deAuth ? q.url.slice(8) : q.url, method: q.method, headers: q.headers }, (s) => { r.writeHead(s.statusCode, { ...s.headers, ...cors }); s.pipe(r); });
  salida.on("error", () => { r.writeHead(502, cors); r.end(); });
  q.pipe(salida);
}).listen(entrada, "127.0.0.1");
