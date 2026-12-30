import { appCelular } from "@/app/residente/app-celular";
import { COOKIE_HUELLA, DOMINIO } from "@/lib/huella";
import { createClient } from "@/lib/supabase/client";

/** Lo que se dice cuando algo no sale. `quitada`: Supabase ya no conoce esta llave. */
export type Fallo = { texto: string; quitada?: boolean };

const abrir = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const cerrar = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** ¿Este aparato puede guardar una llave que abra con la huella? No dice si la persona ya la activó. */
export async function huellaDisponible(): Promise<boolean> {
  const { hostname } = location;
  if (hostname !== DOMINIO && hostname !== "localhost") return false;
  // Dentro de la app de Android solo sirve en las versiones que lo dicen (0.8.2 o más): en las anteriores el navegador de la app no puede.
  const app = appCelular();
  if (app && !(await app.estado().catch(() => null))?.huella) return false;
  if (!(await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false))) return false;
  // Se enciende en Supabase: apagada ahí, aquí no sale nada.
  const ajustes = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return !!ajustes?.passkeys_enabled;
}

/** La llave que se activó en este navegador, o vacío. */
export const llaveDeAqui = () => document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE_HUELLA}=`))?.slice(COOKIE_HUELLA.length + 1) ?? "";
export const olvidarLlave = () => {
  document.cookie = `${COOKIE_HUELLA}=; path=/; max-age=0`;
};

const SIN_RED = "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.";

function deServidor(e: { code?: string; name?: string } | null, otro: string, alEntrar = false): Fallo {
  // Supabase contesta «verification_failed» cuando la llave ya no existe (visto en su versión 2.201), aunque su documentación diga «not_found».
  if (e?.code === "webauthn_credential_not_found" || (alEntrar && e?.code === "webauthn_verification_failed")) return { texto: "Tu huella ya no está activa en Condomia. Entra con tu contraseña y actívala de nuevo en tu cuenta.", quitada: true };
  if (e?.code === "webauthn_challenge_expired" || e?.code === "webauthn_challenge_not_found") return { texto: "Pasó mucho tiempo. Inténtalo de nuevo." };
  if (e?.code === "user_banned") return { texto: "Esta cuenta está bloqueada." };
  if (e?.code === "over_request_rate_limit") return { texto: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." };
  if (e?.name === "AuthRetryableFetchError" || !navigator.onLine) return { texto: SIN_RED };
  return { texto: otro };
}

/** Entra con la llave del celular. Cada vez pide la huella; la sesión dura lo mismo que con la contraseña. */
export async function entrarConHuella(): Promise<Fallo | null> {
  const { auth } = createClient();
  const { data: reto, error } = await auth.passkey.startAuthentication();
  if (error) return deServidor(error, "No se pudo entrar con tu huella. Entra con tu contraseña.");
  const o = reto.options;
  let llave: PublicKeyCredential | null;
  try {
    llave = (await navigator.credentials.get({
      // «required»: el celular siempre pide la huella, el rostro o el PIN, aunque ya esté desbloqueado.
      publicKey: { challenge: abrir(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: "required", allowCredentials: [] },
    })) as PublicKeyCredential | null;
  } catch {
    llave = null; // la canceló, no puso la huella o no hay llave en este celular
  }
  if (!llave) return { texto: "No se leyó tu huella. Inténtalo de nuevo o entra con tu contraseña." };
  const r = llave.response as AuthenticatorAssertionResponse;
  const { error: mal } = await auth.passkey.verifyAuthentication({
    challengeId: reto.challenge_id,
    credential: {
      id: llave.id,
      rawId: cerrar(llave.rawId),
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: cerrar(r.clientDataJSON), authenticatorData: cerrar(r.authenticatorData), signature: cerrar(r.signature), ...(r.userHandle ? { userHandle: cerrar(r.userHandle) } : {}) },
    },
  });
  return mal ? deServidor(mal, "No se pudo entrar con tu huella. Entra con tu contraseña.", true) : null;
}

/** Quita las llaves de todos los aparatos. Al cambiar la contraseña ya lo hace la base; esto es por si allá no se pudo. */
export async function quitarTodas() {
  const { auth } = createClient();
  for (const { id } of (await auth.passkey.list()).data ?? []) await auth.passkey.delete({ passkeyId: id });
}

/** Crea la llave en este celular. Pide otra vez la contraseña: una sesión abierta que alguien encuentre no basta para dejar su huella. */
export async function activarHuella(correo: string, contrasena: string): Promise<{ llave: string } | Fallo> {
  const { auth } = createClient();
  const { error: clave } = await auth.signInWithPassword({ email: correo, password: contrasena });
  if (clave) return clave.code === "invalid_credentials" ? { texto: "La contraseña no es correcta." } : deServidor(clave, "No se pudo revisar tu contraseña. Inténtalo de nuevo.");
  const { data: reto, error } = await auth.passkey.startRegistration();
  if (error) return error.code === "too_many_passkeys" ? { texto: "Ya tienes demasiados aparatos con huella. Quita uno que ya no uses." } : deServidor(error, "No se pudo activar tu huella. Inténtalo de nuevo.");
  const o = reto.options;
  let llave: PublicKeyCredential | null;
  try {
    llave = (await navigator.credentials.create({
      publicKey: {
        challenge: abrir(o.challenge),
        rp: o.rp,
        user: { ...o.user, id: abrir(o.user.id) },
        pubKeyCredParams: o.pubKeyCredParams as PublicKeyCredentialParameters[],
        timeout: o.timeout,
        attestation: "none",
        excludeCredentials: (o.excludeCredentials ?? []).map((c) => ({ id: abrir(c.id), type: "public-key" as const, transports: c.transports as AuthenticatorTransport[] | undefined })),
        // En este aparato (no en otro por código QR), y siempre con la huella, el rostro o el PIN.
        authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", requireResidentKey: true, userVerification: "required" },
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    // Este celular ya tenía una llave de la cuenta (por ejemplo, se borraron los datos del navegador, o Google la pasó de otro celular suyo).
    if ((e as Error).name === "InvalidStateError") {
      const suyas = (await auth.passkey.list()).data ?? [];
      if (suyas.length === 1) return { llave: suyas[0].id };
      // Con varias no se sabe cuál es la de aquí, y nombrarla mal haría que quitara la equivocada.
      if (suyas.length) return { texto: "Este celular ya tenía tu huella, pero no sabemos cuál de estas es. Quítalas todas y actívala de nuevo." };
    }
    llave = null;
  }
  if (!llave) return { texto: "No se activó: no se leyó tu huella. Inténtalo de nuevo." };
  const r = llave.response as AuthenticatorAttestationResponse;
  const { data, error: mal } = await auth.passkey.verifyRegistration({
    challengeId: reto.challenge_id,
    credential: {
      id: llave.id,
      rawId: cerrar(llave.rawId),
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: cerrar(r.clientDataJSON), attestationObject: cerrar(r.attestationObject), transports: (r.getTransports?.() ?? []) as never },
    },
  });
  return mal ? deServidor(mal, "No se pudo activar tu huella. Inténtalo de nuevo.") : { llave: data.id };
}
