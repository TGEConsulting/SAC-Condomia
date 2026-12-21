import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { contextoAdmin } from "@/lib/contexto";
import { actualizarContacto, crearContacto, eliminarContacto } from "../directorio-acciones";
import { invitarDirectorio, reenviarInvitacion } from "../invitar-directorio";
import { pendientesDeInvitar } from "@/lib/invitar";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, Etiqueta, paginar, Paginas, Titulo } from "../ui";

export const metadata = { title: "Directorio · Administración" };

export const maxDuration = 60;

export default async function Directorio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; pagina?: string }> }) {
  const { ok, error, q: qCruda, pagina } = await searchParams;
  const q = (qCruda ?? "").trim().toLowerCase().slice(0, 60);
  const { supabase, user, condominioId } = await contextoAdmin();
  const porInvitar = await pendientesDeInvitar(supabase, condominioId, user.email);
  const { data } = await supabase
    .from("contactos_unidad")
    .select("id, unidad, nombre, tipo, correo, telefono, celular, verificado, invitado_en, codigo_invitacion")
    .eq("condominio_id", condominioId);
  const filas = [...(data ?? [])].sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }) || a.nombre.localeCompare(b.nombre, "es"));
  const sinCorreo = new Set(filas.map((f) => f.unidad)).size - new Set(filas.filter((f) => f.correo).map((f) => f.unidad)).size;
  const encontrados = q ? filas.filter((f) => `${f.unidad} ${f.nombre} ${f.correo ?? ""} ${f.telefono ?? ""} ${f.celular ?? ""}`.toLowerCase().includes(q)) : filas;
  const p = paginar(encontrados, pagina, 30);
  const enlacePagina = (n: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (n > 1) sp.set("pagina", String(n));
    const cadena = sp.toString();
    return cadena ? `/admin/directorio?${cadena}` : "/admin/directorio";
  };
  const marcar = (numero: string) => `tel:${numero.replace(/[^\d+]/g, "")}`;
  const diaInvitado = (cuando: string) => new Date(cuando).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" });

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

      <form action="/admin/directorio" className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar por nombre, unidad, correo o teléfono…" aria-label="Buscar en el directorio" className="min-h-11 w-full max-w-sm border-2 border-navy bg-bg px-3" />
        <button className={botonSecundario}>Buscar</button>
      </form>
      {q && (
        <p role="status" className="mb-3 text-sm text-mute">
          {encontrados.length} resultados de «{q}».{" "}
          <Link href="/admin/directorio" className="inline-flex min-h-11 items-center font-semibold underline">
            Ver todos
          </Link>
        </p>
      )}

      {/* Altas plegadas para que los contactos queden a la vista; se abren si hubo un error. */}
      <details className="mb-3 border-2 border-navy bg-surface" open={!!error}>
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Invitar por correo ({porInvitar.size} por invitar)</span></summary>
      <form action={invitarDirectorio} className="space-y-3 border-t border-line p-4">
        <p className="text-sm">
          {porInvitar.size} correos (propietarios y residentes) por invitar ({filas.filter((f) => f.invitado_en).length} contactos ya invitados). Se envían de 25 en 25; cada correo lleva un enlace para crear su cuenta, vigente 30 días.
        </p>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="confirmo" required className="size-5 accent-green" />
          Confirmo que se enviarán correos reales a propietarios y residentes
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Enviando invitaciones…" disabled={porInvitar.size === 0}>
          Enviar siguiente lote
        </BotonEnvio>
      </form>
      </details>

      <details className="mb-6 border-2 border-navy bg-surface" open={!!error}>
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Agregar contacto</span></summary>
      <form action={crearContacto} className="grid gap-3 border-t border-line p-4 md:grid-cols-[80px_2fr_1fr_2fr_1fr_1fr_auto] md:items-end">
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
          <input name="telefono" type="tel" autoComplete="off" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Celular
          <input name="celular" type="tel" autoComplete="off" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario}>Agregar</BotonEnvio>
      </form>
      </details>

      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas del directorio (arriba)" className="mb-3" />

      {/* Celular: tarjeta de lectura con enlaces para llamar y escribir; la edición va plegada. */}
      <ul className="space-y-3 md:hidden">
        {p.filas.length === 0 && <li className="border-2 border-navy bg-surface p-6 text-center text-mute">{q ? "Ningún contacto coincide con la búsqueda." : "Aún no hay contactos."}</li>}
        {p.filas.map((f) => (
          <li key={f.id} className="border-2 border-navy bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-extrabold [overflow-wrap:anywhere]">{f.nombre}</p>
                <p className="text-sm text-mute">
                  Unidad {f.unidad} · {f.tipo === "propietario" ? "Propietario" : "Residente"}
                </p>
              </div>
              {f.verificado && <Etiqueta tono="verde">Verificado</Etiqueta>}
            </div>
            <ul className="mt-1">
              {f.celular && (
                <li>
                  <a href={marcar(f.celular)} className="flex min-h-11 items-center gap-2 font-semibold underline">
                    <Phone size={18} aria-hidden="true" className="shrink-0" />
                    <span className="sr-only">Llamar al celular</span>
                    {f.celular}
                  </a>
                </li>
              )}
              {f.telefono && (
                <li>
                  <a href={marcar(f.telefono)} className="flex min-h-11 items-center gap-2 font-semibold underline">
                    <Phone size={18} aria-hidden="true" className="shrink-0" />
                    <span className="sr-only">Llamar al teléfono</span>
                    {f.telefono}
                  </a>
                </li>
              )}
              {f.correo && (
                <li>
                  <a href={`mailto:${f.correo}`} className="flex min-h-11 items-center gap-2 font-semibold underline [overflow-wrap:anywhere]">
                    <Mail size={18} aria-hidden="true" className="shrink-0" />
                    <span className="sr-only">Escribir a</span>
                    {f.correo}
                  </a>
                </li>
              )}
            </ul>
            {!f.celular && !f.telefono && !f.correo && <p className="mt-1 text-sm text-mute">Sin teléfono ni correo.</p>}
            <p className="mt-1 text-xs text-mute">
              {f.invitado_en ? `Invitado el ${diaInvitado(f.invitado_en)}` : "Sin invitar"}
              {f.codigo_invitacion ? ` · código de respaldo ${f.codigo_invitacion}` : ""}
            </p>
            <details className="mt-2 border-t border-line">
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                <span>Editar, invitar o eliminar</span>
              </summary>
              <form action={actualizarContacto.bind(null, f.id)} className="grid gap-3 pb-3">
                <label className="block text-sm font-semibold">
                  Unidad
                  <input name="unidad" required defaultValue={f.unidad} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Nombre
                  <input name="nombre" required defaultValue={f.nombre} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Tipo
                  <select name="tipo" defaultValue={f.tipo} className={campo}>
                    <option value="propietario">Propietario</option>
                    <option value="residente">Residente</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Correo
                  <input name="correo" type="email" defaultValue={f.correo ?? ""} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Teléfono
                  <input name="telefono" type="tel" defaultValue={f.telefono ?? ""} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Celular
                  <input name="celular" type="tel" defaultValue={f.celular ?? ""} className={campo} />
                </label>
                <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                  <input type="checkbox" name="verificado" defaultChecked={f.verificado} className="size-5 accent-green" />
                  Datos verificados
                </label>
                <BotonEnvio className={botonPrimario}>Guardar</BotonEnvio>
              </form>
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                {f.correo ? (
                  <form action={reenviarInvitacion.bind(null, f.id)}>
                    <BotonConfirmar className={`${botonSecundario} w-full`} mensaje={`¿Enviar la invitación por correo a ${f.correo}? Se genera un código nuevo y el anterior deja de servir.`}>
                      {f.invitado_en ? "Reenviar invitación" : "Invitar"}
                    </BotonConfirmar>
                  </form>
                ) : (
                  <span className="flex min-h-11 items-center text-xs text-mute">Sin correo para invitar</span>
                )}
                <form action={eliminarContacto.bind(null, f.id)}>
                  <BotonConfirmar className={`${botonSecundario} w-full text-red`} mensaje={`¿Eliminar a ${f.nombre} del directorio? Esta acción no se puede deshacer.`}>
                    Eliminar
                  </BotonConfirmar>
                </form>
              </div>
            </details>
          </li>
        ))}
      </ul>

      {/* Escritorio: tabla editable en línea. */}
      <div id="tabla-directorio" className="hidden overflow-x-auto border-2 border-navy bg-surface md:block">
        <table className="w-full min-w-[1250px] text-left text-sm">
          <thead className="border-b-2 border-navy bg-track">
            <tr>
              {["Unidad", "Nombre", "Tipo", "Correo", "Teléfono", "Celular", "Verificado", "Invitado", "Código de respaldo", "", "", ""].map((h, i) => (
                <th key={i} scope="col" className="p-3 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.filas.length === 0 && (
              <tr>
                <td colSpan={12} className="p-4 text-mute">
                  {q ? "Ningún contacto coincide con la búsqueda." : "Aún no hay contactos."}
                </td>
              </tr>
            )}
            {p.filas.map((f) => {
              const formId = `c-${f.id}`;
              return (
                <tr key={f.id} className="border-b border-line align-middle">
                  <td className="w-20 p-2">
                    <form id={formId} action={actualizarContacto.bind(null, f.id)} />
                    <input form={formId} name="unidad" required defaultValue={f.unidad} aria-label={`Unidad de ${f.nombre}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="nombre" required defaultValue={f.nombre} aria-label={`Nombre, unidad ${f.unidad}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <select form={formId} name="tipo" defaultValue={f.tipo} aria-label={`Tipo de ${f.nombre}`} className={campo}>
                      <option value="propietario">Propietario</option>
                      <option value="residente">Residente</option>
                    </select>
                  </td>
                  <td className="p-2">
                    <input form={formId} name="correo" type="email" defaultValue={f.correo ?? ""} aria-label={`Correo de ${f.nombre}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="telefono" type="tel" defaultValue={f.telefono ?? ""} aria-label={`Teléfono de ${f.nombre}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="celular" type="tel" defaultValue={f.celular ?? ""} aria-label={`Celular de ${f.nombre}`} className={campo} />
                  </td>
                  <td className="p-1">
                    <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                      <input form={formId} type="checkbox" name="verificado" defaultChecked={f.verificado} aria-label={`${f.nombre}: datos verificados`} className="size-5 accent-green" />
                    </label>
                  </td>
                  <td className="p-3 text-xs">{f.invitado_en ? diaInvitado(f.invitado_en) : "–"}</td>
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
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas del directorio" className="mt-4" />
    </>
  );
}
