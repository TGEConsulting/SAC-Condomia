import { redirect } from "next/navigation";

/** El presupuesto ahora es su propio módulo, debajo de Finanzas. */
export default async function PresupuestoAnterior({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { anio } = await searchParams;
  redirect(`/admin/presupuesto?vista=captura${anio ? `&anio=${encodeURIComponent(anio)}` : ""}`);
}
