import Link from "next/link";
import { Check, CalendarDays, ChartColumn, CreditCard, Gavel, Headset, Lock, MessageSquare, ShieldCheck, Smartphone, Wrench } from "lucide-react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { CIFRAS, CONTACTO, MODULOS, PASOS, PLATAFORMA, TESTIMONIOS } from "../contenido";
import { PestanasRol } from "../roles";
import { ImagenesPortada } from "../telefono";
import { Encabezado } from "../encabezado";
import { DatosAplicacion } from "../datos-estructurados";
import { solicitarDemo } from "../acciones";

const ICONOS_PLATAFORMA: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  comunicacion: MessageSquare,
  finanzas: ChartColumn,
  seguridad: ShieldCheck,
  incidencias: Wrench,
  programa: CalendarDays,
  cobranza: CreditCard,
  asambleas: Gavel,
  privacidad: Lock,
  movil: Smartphone,
};

const TITULO = "SAC Condomia: software y app para administrar condominios";
const DESCRIPCION =
  "Software para administrar condominios en México: visitas con QR, paquetería, incidencias, cobranza y finanzas en una sola aplicación. Pide una demostración.";

export const metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: "/plataforma" },
  openGraph: { title: TITULO, description: DESCRIPCION, url: "/plataforma", siteName: "Condomia", locale: "es_MX", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Condomia: administración de condominios en Querétaro" }] },
};

const OFERTA: [string, string][] = [
  ["Precio fundador", "Los primeros 10 condominios que paguen el año completo tienen 30% menos el primer año."],
  ["Garantía de 30 días", "Si en tu primer mes pagado no te sirve, te devolvemos tu pago."],
];

/** Nombre visible del plan que da acceso a la prueba (prueba_config.plan). */
const NOMBRE_PLAN: Record<string, string> = { basico: "Básico", esencial: "Esencial", pro: "Pro", premium: "Premium", empresarial: "Empresarial" };

const PREGUNTAS: [string, string][] = [
  ["¿Cada residente paga algo?", "No. El condominio paga un solo plan y todos los residentes entran con su propio acceso."],
  ["¿Los precios incluyen IVA?", "No. Los precios son en pesos mexicanos más IVA."],
  ["¿Puedo empezar con el Excel que ya tengo?", "Sí. Te ayudamos a cargar viviendas y saldos sin costo."],
  ["¿Puedo cambiar de plan?", "Sí, cuando crezca o se reduzca el número de viviendas."],
];

const campo = "mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3";
const boton =
  "inline-flex min-h-11 items-center border-2 border-navy px-6 py-3 font-extrabold shadow-[6px_6px_0_var(--navy)]";

export default async function Landing({
  searchParams,
}: {
  searchParams: Promise<{ enviado?: string; error?: string }>;
}) {
  const { enviado, error } = await searchParams;
  const supabase = await createClient();
  const [{ data: planes }, { data: prueba }] = await Promise.all([
    supabase.from("planes").select("*").eq("activo", true).order("orden"),
    supabase.from("prueba_config").select("dias, plan, abierta").eq("id", true).maybeSingle(),
  ]);
  // Mismo criterio que /prueba: si el superadministrador la cierra (Panel maestro › Pruebas), aquí solo queda la demostración.
  const pruebaAbierta = prueba?.abierta ?? true;
  const dias = prueba?.dias ?? 14;
  const planPrueba = NOMBRE_PLAN[prueba?.plan ?? "premium"] ?? "Premium";
  const oferta: [string, string][] = pruebaAbierta ? [[`${dias} días gratis`, "Sin tarjeta. Cancela cuando quieras."], ...OFERTA] : OFERTA;
  const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

  return (
    <main className="suave">
      <DatosAplicacion modulos={MODULOS} />
      <Encabezado />

      <section className="relative isolate overflow-hidden border-y-2 border-navy">
        {/* Fondo dinámico: dos fotos que se alternan con un acercamiento lento */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[#132c4b]">
          {[
            { src: "/landing/hero-a.webp", capa: "fondo-capa-a", pos: "center 35%", prioridad: true },
            { src: "/landing/hero-b.webp", capa: "fondo-capa-b", pos: "center 65%", prioridad: false },
          ].map((f) => (
            <div key={f.src} className={`fondo-capa ${f.capa} absolute inset-0`}>
              <div className="fondo-zoom absolute inset-0">
                <Image src={f.src} alt="" fill priority={f.prioridad} sizes="100vw" className="object-cover" style={{ objectPosition: f.pos }} />
              </div>
            </div>
          ))}
          <div className="absolute inset-0 bg-[#132c4b]/70" />
        </div>

        <div className="mx-auto grid w-full max-w-[1200px] items-center gap-10 px-6 py-12 text-white md:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 xl:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h1 className="text-white">
              <span className="block text-base font-semibold tracking-normal text-[#ffb877]">Software para administrar condominios en México</span>
              <span className="mt-2 block text-[2.6rem] leading-[1.02] sm:text-6xl lg:text-[4.25rem]">Administramos tu condominio con las cuentas a la vista.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-[#e8eef5]">
              Visitas con QR, paquetería, incidencias, rondas, comunicados y cobranza en una sola plataforma multi-condominio, con el
              informe del mes siempre disponible para el comité.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 md:gap-4">
              {pruebaAbierta && <Link href="/prueba" className={`${boton} bg-orange text-[#132c4b]`}>Prueba gratis</Link>}
              <a href="#demo" className={`${boton} ${pruebaAbierta ? "bg-white" : "bg-orange"} text-[#132c4b]`}>Solicitar demostración</a>
              {pruebaAbierta ? (
                <a href="#modulos" className="inline-flex min-h-11 items-center px-2 font-extrabold text-white underline">Ver módulos</a>
              ) : (
                <a href="#modulos" className={`${boton} bg-white text-[#132c4b]`}>Ver módulos</a>
              )}
            </div>
            {pruebaAbierta && <p className="mt-4 text-sm text-[#e8eef5]">{dias} días gratis, sin tarjeta.</p>}
          </div>
          <ImagenesPortada />
        </div>
      </section>

      <section className="border-y-2 border-primary bg-primary text-surface">
        <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-6 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {CIFRAS.map((c) => (
            <div key={c.etiqueta}>
              <p className="text-4xl font-extrabold text-[#ffb877]">{c.valor}</p>
              <p className="text-sm opacity-90">{c.etiqueta}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="modulos" className="mx-auto w-full max-w-[1200px] px-6 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-4xl md:text-5xl">
            Una plataforma. <span className="text-[#0891b2]">Todo lo que necesitas.</span>
          </h2>
          <p className="mt-4 text-mute md:text-lg">
            SAC Condomia integra las herramientas que un administrador de condominios necesita para operar con orden y sin papeles, de día a día.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {PLATAFORMA.map((p) => {
            const Icono = ICONOS_PLATAFORMA[p.icono] ?? Headset;
            return (
              <article key={p.titulo} className="rounded-2xl border border-line bg-surface p-6 shadow-[0_6px_20px_rgb(19_44_75/0.06)]">
                <span className="grid size-11 place-items-center rounded-xl" style={{ background: `${p.color}1f` }}>
                  <Icono size={22} color={p.color} />
                </span>
                <h3 className="mt-4 text-xl">{p.titulo}</h3>
                <p className="mt-1 text-sm text-mute">{p.texto}</p>
                <ul className="mt-4 divide-y divide-line text-sm">
                  {p.puntos.map((t) => (
                    <li key={t} className="flex items-start gap-2 py-2">
                      <Check size={16} color={p.color} className="mt-0.5 shrink-0" />
                      {t}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 pb-16">
        <h2 className="mb-6 text-4xl">Una vista para cada rol</h2>
        <PestanasRol />
      </section>

      <section className="border-y-2 border-navy bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-16">
          <h2 className="text-4xl">12 módulos incluidos</h2>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MODULOS.map((m) => (
              <li key={m} className="flex items-center gap-3 border-2 border-navy bg-bg p-3 font-semibold">
                <Check size={18} className="shrink-0 text-orange-dark" /> {m}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="planes" className="mx-auto w-full max-w-[1200px] px-6 py-16">
        <h2 className="text-4xl">Planes</h2>
        <p className="mt-3 max-w-3xl text-mute">
          Pagas por tamaño del condominio, no por usuario: residentes, vigilantes y contador entran sin costo extra. Precios en pesos más IVA; el pago anual equivale a 10 meses. Hecho por quien administra un condominio en Querétaro.
        </p>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {(planes ?? []).map((p) => (
            <article
              key={p.id}
              className={`flex flex-col border-2 border-navy p-6 shadow-[8px_8px_0_var(--navy)] ${p.destacado ? "bg-green text-tinta-fija" : "bg-surface"}`}
            >
              <h3 className="text-2xl">{p.nombre}</h3>
              <p className="mt-3 text-4xl font-extrabold">{p.precio_mensual == null ? "A la medida" : MXN.format(Number(p.precio_mensual))}</p>
              <p className="text-sm opacity-80">{p.nota}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {(p.puntos as string[]).map((x) => (
                  <li key={x} className="flex gap-2">
                    <Check size={16} className="mt-0.5 shrink-0" /> {x}
                  </li>
                ))}
              </ul>
              {/* Los planes con precio llevan a la prueba; el que se cotiza (sin precio) se queda con la demostración. */}
              {pruebaAbierta && p.precio_mensual != null ? (
                <div className="mt-auto flex flex-col pt-6">
                  {/* En modo oscuro la tarjeta destacada es azul claro y el naranja no se distingue: ahí el botón va oscuro. */}
                  <Link href="/prueba" className={`inline-flex min-h-11 items-center justify-center border-2 border-navy bg-orange px-4 font-extrabold text-[#132c4b] ${p.destacado ? "dark:bg-bg dark:text-navy" : ""}`}>
                    Prueba gratis
                  </Link>
                  <a href="#demo" className="mt-1 inline-flex min-h-11 items-center justify-center px-4 text-center text-sm font-semibold underline">
                    Solicitar demostración
                  </a>
                </div>
              ) : (
                <div className="mt-auto flex flex-col pt-6">
                  <a href="#demo" className="inline-flex min-h-11 items-center justify-center border-2 border-navy bg-bg px-4 text-center font-extrabold text-navy">
                    Solicitar demostración
                  </a>
                </div>
              )}
            </article>
          ))}
        </div>

        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {oferta.map(([titulo, detalle]) => (
            <li key={titulo} className="border-2 border-navy bg-surface p-5">
              <p className="font-extrabold">{titulo}</p>
              <p className="text-sm text-mute">{detalle}</p>
            </li>
          ))}
        </ul>
        {pruebaAbierta && (
          <p className="mt-4">
            <Link href="/prueba" className="font-extrabold underline">Pide tu prueba de {dias} días</Link>: tu cuenta queda lista en cuanto confirmas tu correo. Durante la prueba usas el plan {planPrueba}, sin importar cuál contrates después.
          </p>
        )}

        <h3 className="mt-12 text-2xl">Preguntas frecuentes</h3>
        <dl className="mt-4 space-y-4">
          {PREGUNTAS.map(([pregunta, respuesta]) => (
            <div key={pregunta}>
              <dt className="font-extrabold">{pregunta}</dt>
              <dd className="text-mute">{respuesta}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 pb-16">
        <h2 className="text-4xl">Empieza en 4 pasos</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {PASOS.map(([t, d], i) => (
            <li key={t} className="border-2 border-navy bg-surface p-5">
              <p className="text-3xl font-extrabold text-orange-dark">{i + 1}</p>
              <p className="font-extrabold">{t}</p>
              <p className="text-sm text-mute">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {TESTIMONIOS.length > 0 && (
      <section className="border-y-2 border-navy bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-16">
          <h2 className="text-4xl">Lo que dicen</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {TESTIMONIOS.map((t) => (
              <figure key={t.texto} className="border-2 border-navy bg-bg p-5">
                <blockquote className="font-semibold">“{t.texto}”</blockquote>
                <figcaption className="mt-3 text-sm text-mute">{t.autor}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      )}

      <section className="mx-auto w-full max-w-[1200px] px-6 py-12">
        <div className="relative isolate overflow-hidden rounded-3xl text-center text-white shadow-[0_20px_50px_rgb(19_44_75/0.25)]">
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[#1b6f8f]">
            <Image src="/landing/hero-b.webp" alt="" fill sizes="(min-width: 1200px) 1200px, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-br from-[#2aa3bd]/80 via-[#1f86a6]/85 to-[#16607f]/92" />
          </div>
          <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
            <h2 className="text-3xl text-white [text-shadow:0_2px_10px_rgb(0_0_0/0.25)] md:text-5xl">¿Listo para transformar tu condominio?</h2>
            <p className="mx-auto mt-3 max-w-xl text-white/90 md:text-lg">Menos llamadas, más control. Mira SAC Condomia con los datos de tu condominio.</p>

            <ul className="mt-8 grid gap-3 text-center md:grid-cols-3 md:gap-4">
              {[
                ["Demostración", "Con los datos de tu condominio"],
                ["Soporte directo", "WhatsApp y correo"],
                ["Multi-condominio", "Varios condominios, una sola cuenta"],
              ].map(([titulo, detalle]) => (
                <li key={titulo} className="rounded-2xl border border-white/30 bg-white/15 px-4 py-5 backdrop-blur-sm">
                  <p className="text-xl font-extrabold text-white md:text-2xl">{titulo}</p>
                  <p className="mt-1 text-xs text-white/85 md:text-sm">{detalle}</p>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a href="#demo" className="inline-flex min-h-12 items-center rounded-full bg-[#6fb33a] px-6 font-extrabold text-white shadow-lg">Solicitar demostración →</a>
              <a href={CONTACTO.whatsappUrl} className="inline-flex min-h-12 items-center rounded-full bg-white px-6 font-extrabold text-[#16607f] shadow-lg">Hablar por WhatsApp</a>
            </div>

            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-white/90 md:text-sm">
              {["Funciona en celular y computadora", "Sin instalar programas", "Para administradoras y condominios"].map((t) => (
                <li key={t}>✓ {t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="demo" className="mx-auto w-full max-w-[720px] px-6 py-16">
        <h2 className="text-4xl">Solicitar demostración</h2>
        <p className="mt-2 text-mute">
          También puedes escribirnos a{" "}
          <a href={`mailto:${CONTACTO.correo}`} className="font-semibold underline">{CONTACTO.correo}</a> o por{" "}
          <a href={CONTACTO.whatsappUrl} className="font-semibold underline" target="_blank" rel="noopener noreferrer">
            WhatsApp al {CONTACTO.whatsappVisible}
          </a>.
        </p>
        {enviado ? (
          <p role="status" className="mt-6 border-2 border-navy bg-green-soft p-4 font-semibold">
            Gracias. Recibimos tu solicitud y te contactaremos pronto.
          </p>
        ) : (
          <form action={solicitarDemo} className="mt-6 space-y-4 border-2 border-navy bg-surface p-6">
            {error && (
              <p role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
                No pudimos enviar tu solicitud. Revisa los datos e intenta de nuevo.
              </p>
            )}
            <label className="block text-sm font-semibold">
              Nombre
              <input name="nombre" required minLength={2} maxLength={120} autoComplete="name" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Correo
              <input name="correo" type="email" required maxLength={160} autoComplete="email" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Condominio
              <input name="condominio" required minLength={2} maxLength={160} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Número de unidades
              <input name="unidades" type="number" min={1} max={100000} className={campo} />
            </label>
            <div aria-hidden className="absolute -left-[9999px]">
              <label>
                Sitio web
                <input name="sitio" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <p className="text-xs text-mute">
              Usaremos estos datos solo para contactarte. Consulta el <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
            </p>
            <button className={`${boton} w-full justify-center bg-orange text-[#132c4b]`}>Solicitar demostración</button>
          </form>
        )}
      </section>

      <footer className="border-t-2 border-navy bg-surface">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-6 text-sm">
          <p>SAC Condomia, la aplicación de <Link href="/" className="underline">Condomia Administración de condominios</Link> · © TGE Consulting · {CONTACTO.correo}</p>
          <span className="flex gap-4">
            <Link href="/terminos" className="underline">Términos y condiciones</Link>
            <Link href="/privacidad" className="underline">Aviso de privacidad</Link>
          </span>
        </div>
      </footer>
    </main>
  );
}
