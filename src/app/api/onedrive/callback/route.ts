import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { esSuperadmin } from "@/lib/superadmin";
import { conectarCuenta, urlRetorno } from "@/lib/onedrive";

const iguales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Microsoft regresa aquí con el código de autorización. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const volver = (clave: "ok" | "error", texto: string) => {
    const res = NextResponse.redirect(`${url.origin}/maestro/respaldos?${clave}=${encodeURIComponent(texto)}`);
    res.cookies.delete({ name: "onedrive_estado", path: "/api/onedrive" });
    return res;
  };
  if (!(await esSuperadmin())) return NextResponse.redirect(`${url.origin}/login`);
  const estado = (await cookies()).get("onedrive_estado")?.value ?? "";
  const recibido = url.searchParams.get("state") ?? "";
  if (!estado || !iguales(estado, recibido)) return volver("error", "La autorización caducó o no coincide. Vuelve a intentarlo.");
  if (url.searchParams.get("error")) return volver("error", "No se autorizó el acceso a OneDrive.");
  const codigo = url.searchParams.get("code");
  if (!codigo) return volver("error", "Microsoft no devolvió el código de autorización.");
  try {
    const cuenta = await conectarCuenta(adminClient(), codigo, urlRetorno(url.origin));
    return volver("ok", `OneDrive conectado (${cuenta}). El primer respaldo corre esta noche, o usa «Respaldar en OneDrive ahora».`);
  } catch (e) {
    return volver("error", e instanceof Error ? e.message : "No se pudo conectar OneDrive.");
  }
}
