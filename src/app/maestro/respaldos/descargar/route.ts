import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { BUCKET_RESPALDOS } from "@/lib/respaldo";

/** Descarga un respaldo mediante un enlace firmado de 60 segundos (solo el superadministrador). */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!data?.es_superadmin) redirect("/panel");
  const archivo = new URL(request.url).searchParams.get("archivo") ?? "";
  if (!/^respaldo-[\d_-]+\.zip$/.test(archivo)) return new Response("Archivo no válido", { status: 400 });
  const { data: firmado } = await adminClient().storage.from(BUCKET_RESPALDOS).createSignedUrl(archivo, 60, { download: archivo });
  if (!firmado?.signedUrl) return new Response("No encontrado", { status: 404 });
  redirect(firmado.signedUrl);
}
