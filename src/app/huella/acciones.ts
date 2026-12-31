"use server";

import { cookies } from "next/headers";
import { COOKIE_HUELLA } from "@/lib/huella";
import { createClient } from "@/lib/supabase/server";

/**
 * Recuerda en este navegador que aquí se activó la huella. La escribe el servidor porque Safari borra a los 7 días las que escribe la página.
 * La página la lee para enseñar el botón, así que no es httpOnly; solo lleva el número de la llave.
 */
export async function recordarHuella(llave: string) {
  const { data } = await (await createClient()).auth.getUser();
  if (!data.user || !/^[0-9a-f-]{36}$/.test(llave)) return;
  (await cookies()).set(COOKIE_HUELLA, llave, { sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 86400 });
}
