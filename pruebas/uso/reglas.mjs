// Reglas de lo que puede salir hacia PostHog. Correr desde la raíz: node --import ./pruebas/uso/alias.mjs pruebas/uso/reglas.mjs
import { readdirSync } from "node:fs";
import { aparatoDelMes, PANTALLAS, pantallaDeRuta } from "../../src/lib/uso.ts";

let fallas = 0;
const revisa = (nombre, bien) => { console.log(`${bien ? "ok  " : "FALLA"} ${nombre}`); if (!bien) fallas++; };

const app = new URL("../../src/app/", import.meta.url);
const paginas = readdirSync(app, { recursive: true })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => /^(admin|residente|vigilante|contador|proveedor)\/(.*\/)?page\.tsx$/.test(f))
  .map((f) => `/${f.replace(/\/page\.tsx$/, "").replace(/\[[^\]]+\]/g, ":x")}`);
const sinNombre = paginas.filter((p) => !Object.hasOwn(PANTALLAS, p));
const deMas = Object.keys(PANTALLAS).filter((p) => !paginas.includes(p));
revisa(`las ${paginas.length} pantallas tienen nombre${sinNombre.length ? `; faltan ${sinNombre}` : ""}`, paginas.length > 50 && !sinNombre.length);
revisa(`la lista no tiene pantallas que ya no existen${deMas.length ? `; sobran ${deMas}` : ""}`, !deMas.length);

const dato = "53-SECRETO";
const conDato = Object.keys(PANTALLAS).filter((p) => p.includes(":x"));
revisa(`en ${conDato.length} pantallas con casa, folio o código, ese dato no sale`, conDato.every((p) => pantallaDeRuta(p.replace(":x", dato)) === p));
revisa("una pantalla fija gana a la que lleva dato", pantallaDeRuta("/residente/interfon/reglas") === "/residente/interfon/reglas");
revisa("lo que no está en la lista no se registra", ["/pase/ABC123", "/encuesta/xyz", "/maestro", "/login", "/", "/admin/otra/cosa/53", "/residente/recibo/", "/constructor"].every((r) => pantallaDeRuta(r) === null));

const caja = new Map(), guardar = { getItem: (k) => caja.get(k) ?? null, setItem: (k, v) => caja.set(k, v) };
let i = 0; const azar = () => `azar-${++i}`;
const a = aparatoDelMes(guardar, "2026-12", azar);
revisa("el aparato conserva su número dentro del mes", aparatoDelMes(guardar, "2026-12", azar) === a);
revisa("el número cambia al mes siguiente", aparatoDelMes(guardar, "2027-01", azar) !== a);
revisa("si el navegador no deja guardar, no hay número", aparatoDelMes({ getItem() { throw new Error(); }, setItem() {} }) === null);
process.exit(fallas ? 1 : 0);
