import { type NextRequest } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { responderPdfConvenio } from "@/lib/convenio-pdf";

export async function GET(request: NextRequest) {
  const { supabase } = await contextoRol(["residente"]);
  return responderPdfConvenio(supabase, request.nextUrl.searchParams.get("id") ?? "");
}
