import { contextoAdmin } from "@/lib/contexto";
import { quitarLogo, subirLogo } from "../logo-acciones";
import { Aviso, botonPrimario, campo, Titulo } from "../ui";

export default async function Configuracion({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { condominio } = await contextoAdmin();

  return (
    <>
      <Titulo>Configuración del condominio</Titulo>
      <Aviso ok={ok} error={error} />

      <section className="max-w-xl space-y-4 border-2 border-navy bg-surface p-5">
        <h2 className="text-xl">Logo del condominio</h2>
        <p className="text-sm text-mute">
          Se muestra en el menú del administrador, en la aplicación de los residentes y en el estado de cuenta impreso. PNG, JPG o WebP, hasta 1 MB. Mejor si es cuadrado o horizontal y con fondo transparente.
        </p>
        {condominio.logo_url ? (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={condominio.logo_url} alt={`Logo de ${condominio.nombre}`} className="max-h-24 max-w-[200px] border-2 border-navy bg-white object-contain p-2" />
            <form action={quitarLogo}>
              <button className="min-h-11 border-2 border-navy px-4 font-extrabold text-red">Quitar logo</button>
            </form>
          </div>
        ) : (
          <p className="text-sm font-semibold">Aún no hay logo.</p>
        )}
        <form action={subirLogo} className="space-y-3">
          <label className="block text-sm font-semibold">
            {condominio.logo_url ? "Reemplazar logo" : "Subir logo"}
            <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className={campo} />
          </label>
          <button className={botonPrimario}>Guardar logo</button>
        </form>
      </section>
    </>
  );
}
