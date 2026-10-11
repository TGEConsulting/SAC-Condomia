import { conciliarPago, firmaValida, pagosConfigurados } from "@/lib/mercadopago";

/** Aviso de Mercado Pago. No se confía en su contenido: se consulta el pago directamente a la API. */
export async function POST(request: Request) {
  if (!pagosConfigurados()) return new Response("Pagos no configurados", { status: 503 });

  const url = new URL(request.url);
  let dataId = url.searchParams.get("data.id");
  let tipo = url.searchParams.get("type") ?? url.searchParams.get("topic");
  if (!dataId) {
    try {
      const cuerpo = await request.json();
      dataId = cuerpo?.data?.id ? String(cuerpo.data.id) : null;
      tipo = tipo ?? cuerpo?.type ?? null;
    } catch {
      // cuerpo vacío o no JSON
    }
  }
  if (!dataId || (tipo && tipo !== "payment")) return new Response("Ignorado", { status: 200 });
  if (!firmaValida(request, dataId)) return new Response("Firma inválida", { status: 401 });

  await conciliarPago(dataId);
  return new Response("OK", { status: 200 });
}
