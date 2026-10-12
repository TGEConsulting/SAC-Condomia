import { conciliarPago, firmaValida } from "@/lib/mercadopago";
import { cargarConfig } from "@/lib/pagos-config";

/**
 * Aviso de Mercado Pago de un condominio: la dirección lleva su identificador (?c=). No se confía en el contenido:
 * se valida la firma con la clave del condominio y se consulta el pago directamente a la API con sus credenciales.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const condominioId = url.searchParams.get("c") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(condominioId)) return new Response("Falta el condominio", { status: 400 });
  const acceso = await cargarConfig(condominioId, "mercadopago");
  if (!acceso) return new Response("Pagos no configurados", { status: 503 });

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
  if (!firmaValida(request, dataId, acceso.cfg.webhook_secret)) return new Response("Firma inválida", { status: 401 });

  await conciliarPago(dataId, condominioId, acceso.cfg);
  return new Response("OK", { status: 200 });
}
