/** Horas que dura la sesión, contadas desde que se escribió la contraseña (usarla no la alarga). */
export const HORAS_SESION = 24;
/** Solo residentes: así el aviso de la caseta abre la app sin volver a iniciar sesión. */
export const DIAS_SESION_RESIDENTE = 30;

export interface InscripcionSesion {
  rol: string;
  comite: boolean | null;
}

/**
 * La sesión larga es solo para quien es residente y nada más. Si en cualquier condominio es también administrador,
 * vigilante, contador, proveedor o comité, o es superadministrador, se queda en 24 horas: su sesión abre todos sus roles.
 * Sin inscripciones activas (acceso revocado) también son 24 horas.
 */
export function soloResidente(activas: InscripcionSesion[], superadmin: boolean) {
  return !superadmin && activas.length > 0 && activas.every((i) => i.rol === "residente" && !i.comite);
}

/**
 * Cookie de la inscripción elegida. La del residente dura lo mismo que su sesión; sin eso el celular la olvida al cerrar
 * la app y el aviso no abre directo la llamada. No da permisos: la inscripción se valida en la base en cada pantalla.
 */
export function opcionesInscripcion(rol: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    ...(rol === "residente" ? { maxAge: DIAS_SESION_RESIDENTE * 24 * 3600 } : {}),
  };
}
