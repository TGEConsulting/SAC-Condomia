// Antes de compilar: deja el instalador de Android en public/app, para que se descargue desde condomia.mx y no desde otra página.
// Solo acepta el archivo cuya huella está en src/lib/instalador-android.json; con cualquier otro, la compilación se detiene y
// Condomia se queda como estaba. Sin versión anotada no hace nada. Si hay una versión de `prueba`, trae las dos.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const raiz = new URL("../", import.meta.url);
const { para, prueba, ...actual } = JSON.parse(await readFile(new URL("src/lib/instalador-android.json", raiz), "utf8"));
if (!actual.version || para === "nadie") process.exit(0);
const huella = (datos) => createHash("sha256").update(datos).digest("hex");

async function traer({ version, sha256, bytes }) {
  const nombre = `Condomia-${version}.apk`;
  const destino = new URL(`public/app/${nombre}`, raiz);
  const ya = await readFile(destino).catch(() => null);
  if (ya && huella(ya) === sha256) return true;
  // El segundo lugar es la copia ya publicada: sirve si GitHub no contesta o si el repositorio se vuelve privado.
  const lugares = process.env.INSTALADOR_ANDROID_URL
    ? [new URL(nombre, process.env.INSTALADOR_ANDROID_URL).href]
    : [`https://github.com/TGEConsulting/SAC-Condomia/releases/download/android-${version}/${nombre}`, `https://condomia.mx/app/${nombre}`];
  for (const lugar of [...lugares, ...lugares]) {
    try {
      const r = await fetch(lugar, { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      const datos = Buffer.from(await r.arrayBuffer());
      if (datos.length !== bytes || huella(datos) !== sha256) throw new Error("no es el archivo anotado");
      await mkdir(new URL(".", destino), { recursive: true });
      await writeFile(destino, datos);
      console.log(`Instalador de Android ${version}: listo (${bytes} bytes)`);
      return true;
    } catch (e) {
      console.warn(`Instalador de Android: ${new URL(lugar).host}: ${e.message}`);
    }
  }
  console.error(`No se pudo traer el instalador ${version}. No se publica nada.`);
  return false;
}

for (const archivo of [actual, prueba]) if (archivo && !(await traer(archivo))) process.exit(1);
