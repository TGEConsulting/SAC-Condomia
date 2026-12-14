import Link from "next/link";
import { BotonEnvio } from "@/app/admin/componentes";
import { CamposProveedor } from "../../../proveedores-campos";
import { altaProveedorVigilante } from "../../proveedores-acciones";

export const metadata = { title: "Dar de alta un proveedor · Vigilancia" };

export default async function NuevoProveedor({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <Link href="/vigilante/proveedores" className="inline-flex min-h-11 items-center text-sm underline">
        ← Proveedores
      </Link>
      <h1 className="text-2xl">Dar de alta un proveedor</h1>
      <p className="text-sm text-mute">Queda «por aprobar» hasta que el administrador lo autorice. Captura los datos que te muestre su identificación.</p>
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      <form action={altaProveedorVigilante} className="space-y-4 rounded-xl border border-line bg-surface p-4">
        <CamposProveedor />
        <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Guardando…">
          Dar de alta
        </BotonEnvio>
      </form>
    </>
  );
}
