import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { actualizarContacto, crearContacto, eliminarContacto } from "../directorio-acciones";
import { invitarDirectorio, reenviarInvitacion } from "../invitar-directorio";
import { pendientesDeInvitar } from "@/lib/invitar";
import { BotonConfirmar, BotonEnvio, BuscadorTabla } from "../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../ui";

export const maxDuration = 60;

export default async function Directorio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoAdmin();
  const porInvitar = await pendientesDeInvitar(supabase, condominioId, user.email);
  const { data } = await supabase
    .from("contactos_unidad")
    .select("id, unidad, nombre, tipo, correo, telefono, celular, verificado, invitado_en, codigo_invitacion")
    .eq("condominio_id", condominioId);
  const filas = [...(data ?? [])].sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }) || a.nombre.localeCompare(b.nombre, "es"));
  const sinCorreo = new Set(filas.map((f) => f.unidad)).size - new Set(filas.filter((f) => f.correo).map((f) => f.unidad)).size;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Directorio</Titulo>
        <Link href="/admin/usuarios" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
          Usuarios
        </Link>
      </div>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        {filas.length} contactos. {sinCorreo} unidades no tienen ningún correo. Son datos personales: solo los ve el administrador del condominio.
      </p>

      <form action={invitarDirectorio} className="mb-6 space-y-3 border-2 border-navy bg-surface p-4">
        <h2 className="text-xl">Invitar por correo</h2>
        <p className="text-sm">
          {porInvitar.size} correos (propietarios y residentes) por invitar ({filas.filter((f) => f.invitado_en).length} contactos ya invitados). Se envían de 25 en 25; cada correo lleva un enlace para crear su cuenta, vigente 30 días.
        </p>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="confirmo" className="size-5 accent-[#8cc56f]" />
          Confirmo que se enviarán correos reales a propietarios y residentes
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Enviando invitaciones…" disabled={porInvitar.size === 0}>
          Enviar siguiente lote
        </BotonEnvio>
      </form>

      <form action={crearContacto} className="mb-6 grid gap-3 border-2 border-navy bg-surface p-4 md:grid-cols-[80px_2fr_1fr_2fr_1fr_1fr_auto] md:items-end">
        <h2 className="text-xl md:col-span-7">Agregar contacto</h2>
        <label className="block text-sm font-semibold">
          Unidad
          <input name="unidad" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Nombre
          <input name="nombre" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            <option value="propietario">Propietario</option>
            <option value="residente">Residente</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Correo
          <input name="correo" type="email" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Teléfono
          <input name="telefono" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Celular
          <input name="celular" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario}>Agregar</BotonEnvio>
      </form>

      <BuscadorTabla tabla="tabla-directorio" placeholder="Buscar por nombre, unidad, correo o teléfono…" />
      <div id="tabla-directorio" className="overflow-x-auto border-2 border-navy bg-surface">
        <table className="w-full min-w-[1250px] text-left text-sm">
          <thead className="border-b-2 border-navy bg-track">
            <tr>
              {["Unidad", "Nombre", "Tipo", "Correo", "Teléfono", "Celular", "Verificado", "Invitado", "Código de respaldo", "", "", ""].map((h, i) => (
                <th key={i} className="p-3 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && (
              <tr>
                <td colSpan={11} className="p-4 text-mute">
                  Aún no hay contactos.
                </td>
              </tr>
            )}
            {filas.map((f) => {
              const formId = `c-${f.id}`;
              return (
                <tr key={f.id} className="border-b border-line align-middle">
                  <td className="w-20 p-2">
                    <form id={formId} action={actualizarContacto.bind(null, f.id)} />
                    <input form={formId} name="unidad" required defaultValue={f.unidad} aria-label="Unidad" className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="nombre" required defaultValue={f.nombre} aria-label={`Nombre, unidad ${f.unidad}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <select form={formId} name="tipo" defaultValue={f.tipo} aria-label="Tipo" className={campo}>
                      <option value="propietario">Propietario</option>
                      <option value="residente">Residente</option>
                    </select>
                  </td>
                  <td className="p-2">
                    <input form={formId} name="correo" type="email" defaultValue={f.correo ?? ""} aria-label="Correo" className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="telefono" defaultValue={f.telefono ?? ""} aria-label="Teléfono" className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="celular" defaultValue={f.celular ?? ""} aria-label="Celular" className={campo} />
                  </td>
                  <td className="p-3">
                    <input form={formId} type="checkbox" name="verificado" defaultChecked={f.verificado} aria-label="Verificado" className="size-5 accent-[#8cc56f]" />
                  </td>
                  <td className="p-3 text-xs">{f.invitado_en ? new Date(f.invitado_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" }) : "–"}</td>
                  <td className="p-3 font-mono text-xs tracking-wider">{f.codigo_invitacion ?? "–"}</td>
                  <td className="p-2">
                    <button form={formId} className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">
                      Guardar
                    </button>
                  </td>
                  <td className="p-2">
                    {f.correo ? (
                      <form action={reenviarInvitacion.bind(null, f.id)}>
                        <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" etiqueta={`${f.invitado_en ? "Reenviar" : "Invitar"} a ${f.nombre}`} mensaje={`¿Enviar la invitación por correo a ${f.correo}? Se genera un código nuevo y el anterior deja de servir.`}>
                          {f.invitado_en ? "Reenviar" : "Invitar"}
                        </BotonConfirmar>
                      </form>
                    ) : (
                      <span className="text-xs text-mute">sin correo</span>
                    )}
                  </td>
                  <td className="p-2">
                    <form action={eliminarContacto.bind(null, f.id)}>
                      <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold text-red" etiqueta={`Eliminar a ${f.nombre}`} mensaje={`¿Eliminar a ${f.nombre} del directorio? Esta acción no se puede deshacer.`}>
                        Eliminar
                      </BotonConfirmar>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
