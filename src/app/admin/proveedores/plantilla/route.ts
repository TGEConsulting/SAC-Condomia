import { contextoAdmin } from "@/lib/contexto";
import { plantillaProveedores, type Fis, type Prog, type Prov } from "@/lib/plantilla-proveedores";

/** Plantilla de Excel para dar de alta o completar proveedores; trae ya capturados los del catálogo. */
export async function GET() {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const [{ data: provs }, { data: fis }, { data: prog }] = await Promise.all([
    supabase.from("proveedores_autorizados").select("id, nombre, empresa, servicio, telefono, identificacion, unidades, dias, hora_desde, hora_hasta, notas").eq("condominio_id", condominioId).neq("estado", "suspendido").order("nombre"),
    supabase.from("proveedores_fiscales").select("proveedor_id, razon_social, rfc, banco, titular, clabe, cuenta, constancia_fiscal, opinion_cumplimiento, caratula_bancaria").eq("condominio_id", condominioId),
    supabase.from("gastos_programados").select("proveedor_id, monto, dia, cada_meses, mes_inicio").eq("condominio_id", condominioId).eq("activo", true).not("proveedor_id", "is", null),
  ]);

  const buf = await plantillaProveedores(condominio.nombre, (provs ?? []) as Prov[], (fis ?? []) as Fis[], (prog ?? []) as Prog[]);
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Plantilla_Proveedores_Condomia.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
