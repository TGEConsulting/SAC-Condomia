import type { Metadata } from "next";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { urlsFirmadas } from "@/lib/fotos";
import {
  diasRestantes,
  enlaceLlamada,
  enlaceWhatsapp,
  esRubro,
  esTipo,
  etiquetaRubro,
  etiquetaTipo,
  MAX_FOTOS_ANUNCIO,
  REGLAS_MERCADO,
  RUBROS_ANUNCIO,
  TIPOS_ANUNCIO,
} from "@/lib/mercado";
import { botonPrimario, botonSecundario, campo, Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { FotoInput } from "@/app/foto-input";
import { Tarjeta } from "../tarjeta";
import { Regreso } from "../regreso";
import { borrarAnuncio, editarAnuncio, marcarVendido, publicarAnuncio, renovarAnuncio, reportarAnuncio } from "../mercado-acciones";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata: Metadata = { title: "Mercado vecinal · SAC Condomia" };

type Anuncio = {
  id: string;
  user_id: string;
  unidad: string;
  nombre: string;
  tipo: string;
  rubro: string;
  titulo: string;
  descripcion: string | null;
  precio: number | null;
  whatsapp: string | null;
  fotos: string[];
  estado: string;
  motivo_moderacion: string | null;
  vence_en: string;
  creado_en: string;
};

const TONO_TIPO: Record<string, string> = { vendo: "azul", regalo: "verde", servicio: "ambar", busco: "gris" };
const SALTO = "scroll-mt-[calc(6rem+env(safe-area-inset-top))]";
const contacto = "flex min-h-11 flex-1 touch-manipulation items-center justify-center border-2 border-navy px-3 text-sm font-extrabold active:translate-y-px";

function Precio({ a }: { a: Anuncio }) {
  if (a.tipo === "regalo") return <span>Gratis</span>;
  if (a.precio === null) return a.tipo === "busco" ? null : <span className="text-sm font-semibold text-mute">A convenir</span>;
  return <span>{mxn(Number(a.precio))}</span>;
}

function Fotos({ a, urls }: { a: Anuncio; urls: Map<string, string> }) {
  const fotos = a.fotos.map((r) => urls.get(r)).filter((u): u is string => !!u);
  if (!fotos.length) return null;
  return (
    <div className="mt-3 flex gap-2 overflow-x-auto">
      {fotos.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt={`Foto ${i + 1} de ${a.titulo}`} loading="lazy" className="h-28 w-28 border-2 border-navy object-cover" />
        </a>
      ))}
    </div>
  );
}

/** Campos comunes del formulario de publicar y de editar. */
function CamposAnuncio({ a, nombre, whatsapp }: { a?: Anuncio; nombre: string; whatsapp: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold">
          Quiero
          <select key={a?.tipo ?? "vendo"} name="tipo" defaultValue={a?.tipo ?? "vendo"} className={campo}>
            {TIPOS_ANUNCIO.map((t) => (
              <option key={t.clave} value={t.clave}>{t.etiqueta}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Rubro
          <select key={a?.rubro ?? "hogar"} name="rubro" defaultValue={a?.rubro ?? "hogar"} className={campo}>
            {RUBROS_ANUNCIO.map((r) => (
              <option key={r.clave} value={r.clave}>{r.etiqueta}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Título <span aria-hidden>*</span>
        <input name="titulo" required minLength={3} maxLength={80} defaultValue={a?.titulo} placeholder="Ej. Bicicleta rodada 26, poco uso" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Descripción (opcional)
        <textarea name="descripcion" rows={3} maxLength={1000} defaultValue={a?.descripcion ?? ""} className={`${campo} py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Precio en pesos (opcional)
        <input name="precio" inputMode="decimal" maxLength={12} defaultValue={a?.precio ?? ""} placeholder="Vacío = a convenir" className={campo} />
        <span className="mt-1 block text-xs font-normal text-mute">Si eliges «Regalo», el precio no se toma en cuenta.</span>
      </label>
      <label className="block text-sm font-semibold">
        Tu nombre para el anuncio <span aria-hidden>*</span>
        <input name="nombre" required maxLength={60} defaultValue={a?.nombre ?? nombre} autoComplete="given-name" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        WhatsApp para que te contacten <span aria-hidden>*</span>
        <input name="whatsapp" type="tel" inputMode="tel" required maxLength={20} defaultValue={a?.whatsapp ?? whatsapp} placeholder="10 dígitos" autoComplete="tel" className={campo} />
        <span className="mt-1 block text-xs font-normal text-mute">Lo verán los vecinos de tu condominio en este anuncio.</span>
      </label>
    </>
  );
}

export default async function MercadoResidente({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; tipo?: string; rubro?: string }>;
}) {
  const sp = await searchParams;
  const tipo = sp.tipo && esTipo(sp.tipo) ? sp.tipo : "";
  const rubro = sp.rubro && esRubro(sp.rubro) ? sp.rubro : "";
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const ahora = new Date(ahoraMs()).toISOString();

  let consulta = supabase
    .from("mercado_anuncios")
    .select("*")
    .eq("condominio_id", condominioId)
    .eq("estado", "activo")
    .gt("vence_en", ahora)
    .neq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(60);
  if (tipo) consulta = consulta.eq("tipo", tipo);
  if (rubro) consulta = consulta.eq("rubro", rubro);

  const [{ data: vecinos }, { data: mios }, { data: misReportes }, { data: perfil }, { data: contactoFila }] = await Promise.all([
    consulta,
    supabase.from("mercado_anuncios").select("*").eq("condominio_id", condominioId).eq("user_id", user.id).order("creado_en", { ascending: false }),
    supabase.from("mercado_reportes").select("anuncio_id").eq("user_id", user.id),
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    unidad ? supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : Promise.resolve({ data: null }),
  ]);
  const lista = (vecinos ?? []) as Anuncio[];
  const propios = (mios ?? []) as Anuncio[];
  const reportados = new Set((misReportes ?? []).map((r) => r.anuncio_id as string));
  const urls = await urlsFirmadas(supabase, [...lista, ...propios].flatMap((a) => a.fotos));
  const miContacto = ((contactoFila ?? []) as { celular: string | null; telefono: string | null }[])[0];
  const whatsappSugerido = (miContacto?.celular ?? miContacto?.telefono ?? "").replace(/\D/g, "").slice(-10);
  const nombreSugerido = ((perfil?.nombre as string | null) ?? "").split(" ")[0] ?? "";
  const filtrado = !!(tipo || rubro);

  return (
    <>
      <Regreso href="/residente/comunidad">Comunidad</Regreso>
      <h1 className="text-3xl">Mercado vecinal</h1>
      <p className="text-sm">
        Compra, vende, regala u ofrece tus servicios a tus vecinos de {condominio.nombre}. El trato y el pago son directos entre ustedes: la app no cobra
        ni recibe pagos.
      </p>
      <nav aria-label="Secciones de esta pantalla" className="flex flex-wrap gap-2">
        <a href="#publicar" className={`${botonSecundario} inline-flex items-center`}>Publicar un anuncio</a>
        <a href="#mis-anuncios" className={`${botonSecundario} inline-flex items-center`}>
          Mis anuncios{propios.length ? ` (${propios.length})` : ""}
        </a>
      </nav>
      {sp.ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{sp.ok}</p>}
      {sp.error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{sp.error}</p>}

      <form method="get" className="grid grid-cols-2 gap-3 border-2 border-navy bg-surface p-3">
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" defaultValue={tipo} className={campo}>
            <option value="">Todos</option>
            {TIPOS_ANUNCIO.map((t) => (
              <option key={t.clave} value={t.clave}>{t.etiqueta}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Rubro
          <select name="rubro" defaultValue={rubro} className={campo}>
            <option value="">Todos</option>
            {RUBROS_ANUNCIO.map((r) => (
              <option key={r.clave} value={r.clave}>{r.etiqueta}</option>
            ))}
          </select>
        </label>
        <button className={`${botonSecundario} col-span-2`}>Ver anuncios</button>
      </form>

      <h2 className="text-2xl">Anuncios de tus vecinos</h2>
      {!lista.length && (
        <Tarjeta>
          <p className="text-mute">{filtrado ? "No hay anuncios con esos filtros." : "Aún no hay anuncios. ¡Publica el primero!"}</p>
        </Tarjeta>
      )}
      {!!lista.length && (
      <Renglones>
      {lista.map((a) => (
        <Renglon
          key={a.id}
          id={`anuncio-${a.id}`}
          titulo={a.titulo}
          detalle={`${etiquetaRubro(a.rubro)} · unidad ${a.unidad}${a.fotos.length ? " · con fotos" : ""}`}
          valor={<Precio a={a} />}
          estado={<Etiqueta tono={TONO_TIPO[a.tipo]}>{etiquetaTipo(a.tipo)}</Etiqueta>}
        >
          {a.descripcion && <p className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{a.descripcion}</p>}
          <Fotos a={a} urls={urls} />
          <p className="mt-2 text-sm text-mute">
            {a.nombre} · unidad {a.unidad} · {fechaCorta(a.creado_en)}
          </p>
          {a.whatsapp && (
            <div className="mt-3 flex gap-2">
              <a
                href={enlaceWhatsapp(a.whatsapp, `Hola ${a.nombre}, vi tu anuncio «${a.titulo}» en el Mercado vecinal de ${condominio.nombre}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${contacto} bg-green text-tinta-fija`}
              >
                WhatsApp
              </a>
              <a href={enlaceLlamada(a.whatsapp)} className={`${contacto} bg-surface`}>
                Llamar
              </a>
            </div>
          )}
          {reportados.has(a.id) ? (
            <p className="mt-2 text-sm text-mute">Reportaste este anuncio. La administración lo revisará.</p>
          ) : (
            <details className="mt-2">
              <summary className="con-flecha flex min-h-11 cursor-pointer touch-manipulation items-center text-sm font-semibold">
                <span className="underline">Reportar el anuncio o a quien lo publicó</span>
              </summary>
              <form action={reportarAnuncio.bind(null, a.id)} className="space-y-2">
                <label className="block text-sm font-semibold">
                  ¿Qué tiene de malo? <span aria-hidden>*</span>
                  <input name="motivo" required minLength={3} maxLength={300} placeholder="Ej. Ofrece algo prohibido, es engañoso…" className={campo} />
                </label>
                <BotonEnvio className="min-h-11 w-full border-2 border-red bg-surface font-extrabold text-red" pendiente="Enviando…">
                  Enviar reporte
                </BotonEnvio>
              </form>
            </details>
          )}
        </Renglon>
      ))}
      </Renglones>
      )}

      <section id="publicar" className={`${SALTO} border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]`}>
        <h2 className="mb-3 text-lg">Publicar un anuncio</h2>
        {!unidad ? (
          <p className="text-sm font-semibold text-red">Tu cuenta no tiene una unidad asignada. Pide a tu administrador que la registre para poder publicar.</p>
        ) : (
          <form action={publicarAnuncio} className="space-y-3">
            <CamposAnuncio nombre={nombreSugerido} whatsapp={whatsappSugerido} />
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Fotos (opcionales, hasta {MAX_FOTOS_ANUNCIO})</legend>
              {Array.from({ length: MAX_FOTOS_ANUNCIO }, (_, i) => (
                <FotoInput key={i} name={`foto_${i + 1}`} condominioId={condominioId} carpeta="mercado" etiqueta={`Foto ${i + 1}`} camara={false} />
              ))}
            </fieldset>
            <div className="border-2 border-navy bg-bg p-3 text-sm">
              <p className="font-extrabold">Reglas del Mercado vecinal</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {REGLAS_MERCADO.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <label className="mt-3 flex min-h-11 items-center gap-3 font-semibold">
                <input type="checkbox" name="acepto" value="si" required className="size-6 shrink-0" />
                Acepto las reglas
              </label>
            </div>
            <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Publicando…">Publicar anuncio</BotonEnvio>
          </form>
        )}
      </section>

      <h2 id="mis-anuncios" className={`${SALTO} pt-2 text-2xl`}>Mis anuncios</h2>
      {!propios.length && <p className="text-sm text-mute">Aún no has publicado anuncios.</p>}
      {!!propios.length && (
      <Renglones>
      {propios.map((a) => {
        const dias = diasRestantes(a.vence_en);
        const vencido = a.estado === "activo" && dias === 0;
        const moderado = a.estado === "oculto" || a.estado === "en_revision";
        return (
          <Renglon
            key={a.id}
            id={`anuncio-${a.id}`}
            abierto={vencido || moderado}
            titulo={a.titulo}
            detalle={a.estado === "activo" && !vencido ? `${etiquetaTipo(a.tipo)} · ${dias === 1 ? "queda 1 día" : `quedan ${dias} días`}` : etiquetaTipo(a.tipo)}
            valor={<Precio a={a} />}
            estado={
              a.estado === "vendido" ? <Etiqueta>Cerrado</Etiqueta>
              : a.estado === "en_revision" ? <Etiqueta tono="ambar">En revisión</Etiqueta>
              : a.estado === "oculto" ? <Etiqueta tono="rojo">Oculto</Etiqueta>
              : vencido ? <Etiqueta tono="ambar">Venció</Etiqueta>
              : <Etiqueta tono="verde">Visible</Etiqueta>
            }
          >
            <p className="text-mute">
              {etiquetaRubro(a.rubro)} · publicado el {fechaCorta(a.creado_en)}
            </p>
            {vencido && <p className="mt-1 font-semibold">Renuévalo para que tus vecinos lo vuelvan a ver.</p>}
            {a.estado === "oculto" && !a.motivo_moderacion && <p className="mt-1 font-semibold">Lo ocultó la administración.</p>}
            {a.estado === "oculto" && a.motivo_moderacion && <p className="mt-2 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">Motivo: {a.motivo_moderacion}</p>}
            {a.estado === "en_revision" && <p className="mt-2 text-sm">Varios vecinos lo reportaron. No se muestra hasta que la administración lo revise.</p>}
            <Fotos a={a} urls={urls} />
            {!moderado && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <form action={renovarAnuncio.bind(null, a.id)}>
                  <BotonEnvio className={`${botonSecundario} w-full`} pendiente="Renovando…">
                    {a.estado === "vendido" ? "Volver a publicar" : "Renovar 30 días"}
                  </BotonEnvio>
                </form>
                {a.estado === "activo" && (
                  <form action={marcarVendido.bind(null, a.id)}>
                    <BotonConfirmar mensaje={`¿Cerrar «${a.titulo}»? Dejará de verse; puedes volver a publicarlo después.`} className={`${botonSecundario} w-full`}>
                      Ya se vendió / cerrar
                    </BotonConfirmar>
                  </form>
                )}
              </div>
            )}
            {!moderado && (
              <details className="mt-2">
                <summary className="con-flecha flex min-h-11 cursor-pointer touch-manipulation items-center text-sm font-semibold">
                  <span className="underline">Editar anuncio</span>
                </summary>
                <form action={editarAnuncio.bind(null, a.id)} className="space-y-3">
                  <CamposAnuncio a={a} nombre={nombreSugerido} whatsapp={whatsappSugerido} />
                  {!!a.fotos.length && (
                    <fieldset className="space-y-1">
                      <legend className="text-sm font-semibold">Fotos actuales</legend>
                      {a.fotos.map((r, i) => (
                        <label key={r} className="flex min-h-11 items-center gap-3 text-sm">
                          <input type="checkbox" name="quitar_foto" value={r} className="size-6 shrink-0" />
                          Quitar la foto {i + 1}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {a.fotos.length < MAX_FOTOS_ANUNCIO && (
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold">Agregar fotos</legend>
                      {Array.from({ length: MAX_FOTOS_ANUNCIO - a.fotos.length }, (_, i) => (
                        <FotoInput key={i} name={`foto_${i + 1}`} condominioId={condominioId} carpeta="mercado" etiqueta={`Foto nueva ${i + 1}`} camara={false} />
                      ))}
                    </fieldset>
                  )}
                  <BotonEnvio className={`${botonPrimario} w-full`}>Guardar cambios</BotonEnvio>
                </form>
              </details>
            )}
            <form action={borrarAnuncio.bind(null, a.id)} className="mt-2">
              <BotonConfirmar mensaje={`¿Borrar «${a.titulo}»? No se puede deshacer.`} className="min-h-11 w-full border-2 border-red bg-surface font-extrabold text-red">
                Borrar anuncio
              </BotonConfirmar>
            </form>
          </Renglon>
        );
      })}
      </Renglones>
      )}
    </>
  );
}
