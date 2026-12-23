import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { esSuperadmin } from "@/lib/superadmin";
import { oneDriveConfigurado, urlAutorizacion, urlRetorno } from "@/lib/onedrive";

/** Lleva al superadministrador a Microsoft para autorizar el respaldo en su OneDrive. */
export async function GET(request: Request) {
  const origen = new URL(request.url).origin;
  if (!(await esSuperadmin())) return NextResponse.redirect(`${origen}/login`);
  if (!oneDriveConfigurado()) return NextResponse.redirect(`${origen}/maestro/respaldos?error=${encodeURIComponent("Faltan MS_CLIENT_ID y MS_CLIENT_SECRET en el servidor.")}`);
  const estado = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(urlAutorizacion(estado, urlRetorno(origen)));
  res.cookies.set("onedrive_estado", estado, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/onedrive" });
  return res;
}
