import { guardarCelular, type Celular } from "./push-acciones";

/** Lo que la app de Condomia para celular le ofrece a la página (movil/android, CasetaPlugin.java). En el navegador no existe. */
type Caseta = {
  /** `avisos`: Android la deja avisar. `timbre`: además tiene pantalla completa y micrófono. */
  /** `version`: el número de esta versión de la app. No lo dicen la app de prueba ni las anteriores a la 0.5.0. */
  /** `casa`: esta versión suena también cuando una casa llama a la caseta. */
  /** `callado`: por qué las llamadas no se van a oír en este celular (silencio, volumen en cero…). Solo viene si no se van a oír. */
  /** `huella`: el navegador de la app puede guardar y usar la llave que se abre con la huella (0.8.2 o más). */
  estado(): Promise<{ avisos: boolean; timbre: boolean; version?: number; casa?: boolean; callado?: string; huella?: boolean }>;
  /** El registro de este celular en Firebase, o vacío si esta versión de la app no lo tiene, y las claves para cifrarle los avisos. */
  registrar(): Promise<Celular>;
  pedirAvisos(): Promise<{ avisos: boolean }>;
  /** Abre la pantalla de la app para dar los permisos del timbre y probarlo. */
  ajustes(): Promise<void>;
  /** Borra en Firebase el identificador de este celular; si no hay señal, la app lo hace la próxima vez. Las versiones viejas no lo tienen. */
  olvidar?(): Promise<void>;
  /** Abre el navegador del celular para descargar la versión más nueva. */
  actualizar?(): Promise<void>;
  /** Calla esta llamada en este celular. */
  callar(o: { llamada: string }): Promise<void>;
};

export const appCelular = (): Caseta | null =>
  typeof window === "undefined" ? null : ((window as { Capacitor?: { Plugins?: { Caseta?: Caseta } } }).Capacitor?.Plugins?.Caseta ?? null);

let registro: Promise<string> | null = null;

const ACEPTADO = "app:avisos-por-google";
const CAMBIO = "condomia:avisos-de-app";

/** ¿Esta persona ya leyó en la tarjeta que sus avisos pasan por Google y los activó? Antes de eso Firebase no sabe de este celular. */
export function avisosAceptados(): boolean {
  try {
    return localStorage.getItem(ACEPTADO) === "1";
  } catch {
    return false;
  }
}

/** Al tocar el botón de la tarjeta: a partir de aquí el celular se registra en Firebase. */
export function aceptarAvisos(): void {
  try {
    localStorage.setItem(ACEPTADO, "1");
  } catch {
    /* sin almacenamiento no se puede recordar: la tarjeta seguirá saliendo */
  }
  void registrarCelular();
  window.dispatchEvent(new Event(CAMBIO));
}

/** Corre `f` cuando algo pudo cambiar: se aceptaron los avisos aquí mismo o la persona volvió de los ajustes del celular. */
export function alCambiarAvisos(f: () => void): () => void {
  window.addEventListener(CAMBIO, f);
  document.addEventListener("visibilitychange", f);
  return () => {
    window.removeEventListener(CAMBIO, f);
    document.removeEventListener("visibilitychange", f);
  };
}

/** Al cerrar la sesión: la siguiente persona que entre en este celular vuelve a ver la tarjeta. No espera a Firebase. */
export function olvidarCelular(): void {
  const app = appCelular();
  if (!app) return;
  registro = null;
  try {
    localStorage.removeItem(ACEPTADO);
  } catch {
    /* se ignora */
  }
  void app.olvidar?.().catch(() => null);
}

/**
 * Registra este celular con la cuenta que está abierta y devuelve su registro, o vacío si no se pudo o si la persona todavía no
 * acepta los avisos. Una vez por visita.
 */
export function registrarCelular(): Promise<string> {
  const app = appCelular();
  if (!app || !avisosAceptados()) return Promise.resolve("");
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

/** ¿La llamada suena por su cuenta en la app? Entonces la página no pone otro timbre encima. `deCasa`: la de una casa a la caseta. */
export async function suenaEnLaApp(deCasa = false): Promise<boolean> {
  const app = appCelular();
  if (!app) return false;
  const [estado, r] = await Promise.all([app.estado().catch(() => null), registrarCelular()]);
  return !!estado?.avisos && !!r && (!deCasa || !!estado.casa);
}
