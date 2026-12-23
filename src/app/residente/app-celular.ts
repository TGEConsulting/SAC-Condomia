import { guardarCelular, type Celular } from "./push-acciones";

/** Lo que la app de Condomia para celular le ofrece a la página (movil/android, CasetaPlugin.java). En el navegador no existe. */
type Caseta = {
  /** `avisos`: Android la deja avisar. `timbre`: además tiene pantalla completa y micrófono. */
  estado(): Promise<{ avisos: boolean; timbre: boolean }>;
  /** El registro de este celular en Firebase, o vacío si esta versión de la app no lo tiene, y las claves para cifrarle los avisos. */
  registrar(): Promise<Celular>;
  pedirAvisos(): Promise<{ avisos: boolean }>;
  /** Abre la pantalla de la app para dar los permisos del timbre y probarlo. */
  ajustes(): Promise<void>;
  /** Calla esta llamada en este celular. */
  callar(o: { llamada: string }): Promise<void>;
};

export const appCelular = (): Caseta | null =>
  typeof window === "undefined" ? null : ((window as { Capacitor?: { Plugins?: { Caseta?: Caseta } } }).Capacitor?.Plugins?.Caseta ?? null);

let registro: Promise<string> | null = null;

/** Registra este celular con la cuenta que está abierta y devuelve su registro, o vacío si no se pudo. Una vez por visita. */
export function registrarCelular(): Promise<string> {
  const app = appCelular();
  if (!app) return Promise.resolve("");
  registro ??= app
    .registrar()
    .then(async (r) => (r.registro && (await guardarCelular(r)) ? r.registro : ""))
    .catch(() => "")
    .then((r) => {
      if (!r) registro = null; // sin red o sin registro: se vuelve a intentar
      return r;
    });
  return registro;
}

/** ¿La llamada suena por su cuenta en la app? Entonces la página no pone otro timbre encima. */
export async function suenaEnLaApp(): Promise<boolean> {
  const app = appCelular();
  if (!app) return false;
  const [estado, r] = await Promise.all([app.estado().catch(() => null), registrarCelular()]);
  return !!estado?.avisos && !!r;
}
