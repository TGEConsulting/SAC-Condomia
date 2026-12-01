import "server-only";
import DigestFetch from "digest-fetch";

/** Respuesta estándar de ISAPI en JSON. */
interface RespuestaIsapi {
  statusCode?: number;
  statusString?: string;
  subStatusCode?: string;
  errorMsg?: string;
}

export interface UsuarioHikvision {
  employeeNo: string;
  nombre: string;
  /** Si el usuario puede abrir puertas. */
  habilitado?: boolean;
  /** Números de puerta del controlador a los que da acceso (por defecto la 1). */
  puertas?: number[];
}

export class HikvisionError extends Error {
  constructor(
    mensaje: string,
    readonly estado?: number,
  ) {
    super(mensaje);
    this.name = "HikvisionError";
  }
}

const TIMEOUT_MS = 15_000;
// Vigencia amplia: el control real de acceso se hace con Valid.enable.
const VIGENCIA = { beginTime: "2024-01-01T00:00:00", endTime: "2037-12-31T23:59:59", timeType: "local" } as const;

function config() {
  const { HIKVISION_TUNNEL_URL, HIKVISION_USER, HIKVISION_PASSWORD, CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET } = process.env;
  if (!HIKVISION_TUNNEL_URL || !HIKVISION_USER || !HIKVISION_PASSWORD) {
    throw new HikvisionError("Falta configurar las variables de entorno de Hikvision / Cloudflare.");
  }
  return { url: HIKVISION_TUNNEL_URL.replace(/\/+$/, ""), usuario: HIKVISION_USER, clave: HIKVISION_PASSWORD, cfId: CF_ACCESS_CLIENT_ID ?? "", cfSecret: CF_ACCESS_CLIENT_SECRET ?? "" };
}

/** Llamada ISAPI autenticada (Digest MD5 + credenciales de Cloudflare Access). */
async function isapi(metodo: "PUT" | "POST", ruta: string, cuerpo: unknown): Promise<RespuestaIsapi> {
  const c = config();
  const cliente = new DigestFetch(c.usuario, c.clave, { algorithm: "MD5" });
  let res: Response;
  try {
    res = (await cliente.fetch(`${c.url}${ruta}`, {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        // Solo con túnel de Cloudflare Access; con conexión directa por IP no se envían.
        ...(c.cfId && c.cfSecret ? { "CF-Access-Client-Id": c.cfId, "CF-Access-Client-Secret": c.cfSecret } : {}),
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })) as Response;
  } catch {
    throw new HikvisionError("No se pudo conectar con el controlador de acceso. Verifica el túnel de Cloudflare.");
  }
  const texto = await res.text();
  let datos: RespuestaIsapi = {};
  try {
    datos = texto ? (JSON.parse(texto) as RespuestaIsapi) : {};
  } catch {
    // Respuesta no JSON (p. ej. página de Cloudflare): se reporta por el código HTTP.
  }
  if (!res.ok || (datos.statusCode !== undefined && datos.statusCode !== 1)) {
    const detalle = datos.errorMsg ?? datos.subStatusCode ?? datos.statusString ?? `HTTP ${res.status}`;
    throw new HikvisionError(`El controlador rechazó la operación (${detalle}).`, res.status);
  }
  return datos;
}

/** Crea o actualiza un usuario en el controlador. */
export async function upsertUsuarioHikvision({ employeeNo, nombre, habilitado = true, puertas = [1] }: UsuarioHikvision): Promise<void> {
  await isapi("PUT", "/ISAPI/AccessControl/UserInfo/SetUp?format=json", {
    UserInfo: {
      employeeNo,
      name: nombre.slice(0, 32),
      userType: "normal",
      Valid: { enable: habilitado, ...VIGENCIA },
      doorRight: puertas.join(","),
      RightPlan: puertas.map((doorNo) => ({ doorNo, planTemplateNo: "1" })),
    },
  });
}

/** Da de alta al usuario y le asigna la tarjeta/tag. */
export async function asignarTagHikvision(usuario: UsuarioHikvision & { cardNo: string }): Promise<void> {
  await upsertUsuarioHikvision(usuario);
  await isapi("POST", "/ISAPI/AccessControl/CardInfo/Record?format=json", {
    CardInfo: { employeeNo: usuario.employeeNo, cardNo: usuario.cardNo, cardType: "normalCard" },
  });
}

/** Elimina un tag del controlador. */
export async function eliminarTagHikvision(cardNo: string): Promise<void> {
  await isapi("PUT", "/ISAPI/AccessControl/CardInfo/Delete?format=json", {
    CardInfoDelCond: { CardNoList: [{ cardNo }] },
  });
}

/** Habilita o suspende al usuario sin borrar su tag. */
export async function cambiarEstadoUsuarioHikvision(employeeNo: string, habilitado: boolean): Promise<void> {
  await isapi("PUT", "/ISAPI/AccessControl/UserInfo/Modify?format=json", {
    UserInfo: { employeeNo, Valid: { enable: habilitado, ...VIGENCIA } },
  });
}
