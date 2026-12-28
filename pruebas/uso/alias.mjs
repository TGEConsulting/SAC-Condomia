// Deja que Node abra los archivos .ts de src, que se importan entre sí sin extensión.
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, sig) => { try { return sig(s, c); } catch (e) { if (s.startsWith("./")) return sig(`${s}.ts`, c); throw e; } } });
