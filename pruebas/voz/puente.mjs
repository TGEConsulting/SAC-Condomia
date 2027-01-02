// Supabase de mentira para las pruebas: responde como PostgREST y Auth sobre la base local (PGHOST, PGPORT, PGDATABASE).
// No comprueba firmas: jamás usarlo fuera de una prueba.
import http from "node:http";
import { execFile } from "node:child_process";
const lit = (v) => v === null || v === undefined ? "null" : typeof v === "object" ? (Array.isArray(v) ? lit(`{${v.map((x) => JSON.stringify(String(x))).join(",")}}`) : lit(JSON.stringify(v)) + "::jsonb") : typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const id = (x) => { if (!/^[a-z_][a-z0-9_]*$/i.test(x)) throw new Error("id " + x); return `"${x}"`; };
const correr = (sub, rol, sql) => new Promise((ok, mal) => execFile("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-c", `begin; set local role ${rol}; set local request.jwt.claim.sub = '${sub ?? ""}'; ${sql}; commit;`], { maxBuffer: 1e8 }, (e, out, err) => {
  if (!e) return ok(out.trim());
  const m = /ERROR:\s+(\w{5}): (.*)/.exec(err) ?? [, "XX000", err]; mal({ code: m[1], message: m[2] });
}));
const cond = (c, v) => {
  let no = ""; if (v.startsWith("not.")) { no = "not "; v = v.slice(4); }
  const i = v.indexOf("."), op = v.slice(0, i), x = v.slice(i + 1);
  const s = op === "is" ? `${id(c)} is ${x === "null" ? "null" : x}` : op === "in" ? `${id(c)}::text in (${x.slice(1, -1).split(",").filter(Boolean).map((y) => lit(y.replace(/"/g, ""))).join(",") || "null"})` : `${id(c)} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} ${lit(x)}`;
  return `${no}(${s})`;
};
const VACIO = new Set(["42P01", "42703", "42883"]);
http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://x"); let cuerpo = ""; for await (const c of q) cuerpo += c;
  const cab = { "access-control-allow-origin": q.headers.origin ?? "*", "access-control-allow-headers": q.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range", "content-type": "application/json" };
  const fin = (c, d, h = {}) => { r.writeHead(c, { ...cab, ...h }); r.end(d === undefined || q.method === "HEAD" ? "" : typeof d === "string" ? d : JSON.stringify(d)); };
  if (q.method === "OPTIONS") return fin(200, "");
  const tk = (q.headers.authorization ?? "").replace("Bearer ", ""); let sub = null; try { sub = JSON.parse(Buffer.from(tk.split(".")[1], "base64url")).sub; } catch {}
  const rol = tk === "servicio" ? "service_role" : sub ? "authenticated" : "anon";
  if (u.pathname === "/auth/v1/user") return sub ? fin(200, { id: sub, aud: "authenticated", role: "authenticated", email: "persona@ejemplo.test", last_sign_in_at: new Date(Date.now() - 3600e3).toISOString(), app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" }) : fin(401, { message: "no" });
  if (u.pathname === "/auth/v1/logout") return fin(204);
  try {
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const f = u.pathname.split("/").pop(), a = JSON.parse(cuerpo || "{}");
      const set = await correr(null, "postgres", `select proretset::int from pg_proc where proname=${lit(f)} and pronamespace='public'::regnamespace limit 1`);
      if (!set) return fin(200, "[]");
      const args = Object.entries(a).map(([k, v]) => `${id(k)} => ${Array.isArray(v) && k === "p_llamadas" ? lit(v) + "::uuid[]" : lit(v)}`).join(", ");
      const out = await correr(sub, rol, set === "1" ? `select coalesce(json_agg(t),'[]') from public.${id(f)}(${args}) t` : `select to_json(public.${id(f)}(${args}))`);
      return fin(out ? 200 : 204, out || undefined);
    }
    const t = id(u.pathname.split("/").pop()), donde = [], prefer = q.headers.prefer ?? "", uno = (q.headers.accept ?? "").includes("pgrst.object");
    for (const [k, v] of u.searchParams) if (!["select", "order", "limit", "offset", "columns", "on_conflict", "or"].includes(k)) donde.push(cond(k, v)); 
    const w = donde.length ? " where " + donde.join(" and ") : "";
    if (q.method === "POST") { const o = [].concat(JSON.parse(cuerpo)), llave = u.searchParams.get("on_conflict"); await correr(sub, rol, o.map((f) => `insert into public.${t} (${Object.keys(f).map(id)}) values (${Object.values(f).map(lit)})${llave && prefer.includes("merge-duplicates") ? ` on conflict (${llave.split(",").map(id)}) do update set ${Object.keys(f).map((c) => `${id(c)}=excluded.${id(c)}`)}` : ""}`).join(";")); return fin(201, undefined); }
    if (q.method === "PATCH") { const o = JSON.parse(cuerpo); const s = u.searchParams.get("select"); const out = await correr(sub, rol, `with x as (update public.${t} set ${Object.entries(o).map(([k, v]) => `${id(k)}=${lit(v)}`)}${w}${s ? " returning *" : ""}) ${s ? "select coalesce(json_agg(x),'[]') from x" : "select 1"}`.replace(/^with x as \((update[^]*)\) select 1$/, "$1")); return fin(s ? 200 : 204, s ? out : undefined); }
    if (q.method === "DELETE") { await correr(sub, rol, `delete from public.${t}${w}`); return fin(204); }
    let sel = u.searchParams.get("select") ?? "*"; const emb = [...sel.matchAll(/(\w+)\(([^)]*)\)/g)]; sel = sel.replace(/,?\s*\w+\([^)]*\)/g, "");
    let cols = sel.split(",").map((c) => c.trim()).filter(Boolean).map((c) => (c === "*" ? "*" : id(c))).join(",");
    for (const [, e, c] of emb) cols += `, (select json_build_object(${c.split(",").map((x) => `${lit(x.trim())}, z.${id(x.trim())}`)}) from public.${id(e)} z where z.id=${t}.${id(e.replace(/s$/, "") + "_id")}) as ${id(e)}`;
    const ord = (u.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => { const [c, ...m] = o.split("."); return `${id(c)} ${m.includes("desc") ? "desc" : "asc"}`; }).join(",");
    const lim = u.searchParams.get("limit"), off = u.searchParams.get("offset");
    const n = prefer.includes("count") ? await correr(sub, rol, `select count(*) from (select 1 from public.${t}${w}) c`).catch((e) => { if (!VACIO.has(e.code)) throw e; return "0"; }) : "*";
    const out = q.method === "HEAD" ? "[]" : await correr(sub, rol, `select coalesce(json_agg(f),'[]') from (select ${cols} from public.${t}${w}${ord ? " order by " + ord : ""}${lim ? " limit " + Number(lim) : ""}${off ? " offset " + Number(off) : ""}) f`);
    if (uno) { const a = JSON.parse(out); return a.length === 1 ? fin(200, a[0]) : fin(406, { code: "PGRST116", message: "no rows", details: "0 rows" }); }
    fin(200, out, { "content-range": `*/${n}` });
  } catch (e) {
    if (VACIO.has(e.code) && !/interfon|visitas|notificaciones/.test(e.message)) return fin(200, (q.headers.accept ?? "").includes("pgrst.object") ? "null" : "[]", { "content-range": "*/0" });
    console.error(q.method, u.pathname + u.search, e); fin(e.code === "42501" ? 403 : 400, { code: e.code ?? "XX000", message: e.message ?? String(e) });
  }
}).listen(Number(process.env.PUENTE_PUERTO ?? 54321), "127.0.0.1", () => console.log("puente"));
