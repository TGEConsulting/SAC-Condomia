import { contextoAdmin } from "@/lib/contexto";
import { responderPdfConvenio } from "@/lib/convenio-pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await contextoAdmin();
  return responderPdfConvenio(supabase, (await params).id);
}
