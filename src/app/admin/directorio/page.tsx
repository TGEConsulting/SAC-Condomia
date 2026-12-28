import { Enlace as Link } from "@/app/enlace";
import { Mail, Phone } from "lucide-react";
import { contextoAdmin } from "@/lib/contexto";
import { actualizarContacto, crearContacto, eliminarContacto } from "../directorio-acciones";
import { invitarDirectorio, reenviarInvitacion } from "../invitar-directorio";
import { pendientesDeInvitar } from "@/lib/invitar";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { Renglon, Renglones } from "@/app/renglon";
import { ahoraMs } from "@/lib/fechas";
import { PanelEdicion } from "../panel-edicion";

export const metadata = { title: "Directorio · Administración" };

export const maxDuration = 60;

type Contacto = { id: string; unidad: string; nombre: string; tipo: string; correo: string | null; telefono: string | null; celular: string | null; verificado: boolean; invitado_en: string | null; codigo_invitacion: string | null };

/** Formulario de un contacto, con invitar y eliminar. Lo usan el renglón del celular y el panel de la computadora. */
function EdicionContacto({ f }: { f: Contacto }) {
  return (
    <>
      <form action={actualizarContacto.bind(null, f.id)} className="grid gap-3 pb-4">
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
          <select key={f.tipo} name="tipo" defaultValue={f.tipo} className={campo}>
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
    </>
  );
}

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
  const sello = ahoraMs();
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
        <input name="q" type="search" defaultValue={q} placeholder="Nombre, unidad o correo…" aria-label="Buscar en el directorio" className="min-h-11 w-full max-w-sm border-2 border-navy bg-bg px-3" />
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

      {/* Celular: un renglón por contacto; al tocarlo aparecen los enlaces para llamar y escribir, y la edición plegada. */}
      <div className="md:hidden">
        {p.filas.length === 0 ? (
          <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{q ? "Ningún contacto coincide con la búsqueda." : "Aún no hay contactos."}</p>
        ) : (
          <Renglones>
            {p.filas.map((f) => (
              <Renglon key={f.id} titulo={f.nombre} detalle={`Unidad ${f.unidad} · ${f.tipo === "propietario" ? "Propietario" : "Residente"}`} estado={f.verificado ? <Etiqueta tono="verde">Verificado</Etiqueta> : undefined}>
                <ul>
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
                {!f.celular && !f.telefono && !f.correo && <p className="text-mute">Sin teléfono ni correo.</p>}
                <p className="mt-1 text-xs text-mute">
                  {f.invitado_en ? `Invitado el ${diaInvitado(f.invitado_en)}` : "Sin invitar"}
                  {f.codigo_invitacion ? ` · código de respaldo ${f.codigo_invitacion}` : ""}
                </p>
                <PanelEdicion boton="Editar, invitar o eliminar" titulo={f.nombre} descripcion={`Unidad ${f.unidad}`} sello={sello} className={`${botonSecundario} mt-2 w-full`}>
                  <EdicionContacto f={f} />
                </PanelEdicion>
              </Renglon>
            ))}
          </Renglones>
        )}
      </div>

      {/* Computadora: tabla de lectura; cada contacto se edita en su panel, para no cambiar un dato sin querer. */}
      <div id="tabla-directorio" className="hidden md:block">
        <Tabla columnas={["Unidad", "Nombre", "Correo", "Teléfonos", "Estado", ""]} vacio={q ? "Ningún contacto coincide con la búsqueda." : "Aún no hay contactos."}>
          {p.filas.map((f) => (
            <tr key={f.id}>
              <td className={`${celda} font-extrabold`}>{f.unidad}</td>
              <td className={celda}>
                <span className="font-semibold [overflow-wrap:anywhere]">{f.nombre}</span>
                <span className="block text-xs text-mute">{f.tipo === "propietario" ? "Propietario" : "Residente"}</span>
              </td>
              <td className={`${celda} [overflow-wrap:anywhere]`}>{f.correo ? <a href={`mailto:${f.correo}`} className="underline">{f.correo}</a> : <span className="text-mute">Sin correo</span>}</td>
              <td className={`${celda} whitespace-nowrap`}>
                {f.celular && <span className="block">{f.celular}</span>}
                {f.telefono && <span className="block">{f.telefono}</span>}
                {!f.celular && !f.telefono && <span className="text-mute">Sin teléfono</span>}
              </td>
              <td className={celda}>
                {f.verificado ? <Etiqueta tono="verde">Verificado</Etiqueta> : <Etiqueta tono="gris">Sin verificar</Etiqueta>}
                <span className="mt-1 block text-xs text-mute">
                  {f.invitado_en ? `Invitado el ${diaInvitado(f.invitado_en)}` : "Sin invitar"}
                  {f.codigo_invitacion ? ` · código ${f.codigo_invitacion}` : ""}
                </span>
              </td>
              <td className={celda}>
                <PanelEdicion etiqueta={`Editar a ${f.nombre}`} titulo={f.nombre} descripcion={`Unidad ${f.unidad}`} sello={sello} className={botonSecundario}>
                  <EdicionContacto f={f} />
                </PanelEdicion>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas del directorio" className="mt-4" />
    </>
  );
}
