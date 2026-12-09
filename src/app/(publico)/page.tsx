import Link from "next/link";
import Image from "next/image";
import { Check, FileCheck2, Gavel, Landmark, MessageSquare, Paperclip, ShieldCheck, Users, Wrench } from "lucide-react";
import { CONTACTO, MODULOS } from "./contenido";
import { COMPROMISOS, INFORME_EJEMPLO, PARA_QUIEN, PREGUNTAS, PROCESO, SERVICIOS } from "./empresa";
import { PestanasRol } from "./roles";
import { solicitarPropuesta } from "./acciones";

export const metadata = {
  title: "Condomia: administración de condominios con las cuentas a la vista",
  description:
    "Administramos condominios en Querétaro: finanzas, cobranza, mantenimiento, seguridad y asambleas, con cada gasto comprobado y a la vista del comité en la aplicación SAC Condomia.",
};

const ICONOS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  finanzas: Landmark,
  mantenimiento: Wrench,
  seguridad: ShieldCheck,
  asambleas: Gavel,
  comunicacion: MessageSquare,
  comite: Users,
};

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const ancho = "mx-auto w-full max-w-[1200px] px-5 sm:px-6";
const botonBase = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 font-extrabold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0";
const principal = `${botonBase} bg-orange text-[#132c4b]`;
const campo = "mt-1 min-h-12 w-full rounded-lg border border-mute bg-surface px-3";

/** El informe del mes, como lo ve el comité. Es lo que distingue a Condomia: por eso abre la página. */
function InformeEjemplo() {
  const { saldoInicial, ingresos, egresos } = INFORME_EJEMPLO;
  const suma = (f: [string, number][]) => f.reduce((s, [, v]) => s + v, 0);
  const totalIngresos = suma(ingresos);
  const totalEgresos = suma(egresos);
  const renglon = "flex items-baseline justify-between gap-4 py-1.5";
  return (
    <figure className="relative">
      <div aria-hidden className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-orange" />
      <div className="relative rounded-2xl border border-navy bg-surface p-5 text-navy sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="text-lg font-extrabold leading-tight">Informe del mes</p>
            <p className="text-sm text-mute">Condominio de ejemplo, 120 casas</p>
          </div>
          <span className="rounded-full bg-green-soft px-3 py-1 text-xs font-extrabold">Conciliado con el banco</span>
        </div>
        <dl className="mt-3 text-sm tabular-nums">
          <div className={renglon}>
            <dt className="text-mute">Saldo en banco al inicio</dt>
            <dd className="font-semibold">{MXN.format(saldoInicial)}</dd>
          </div>
          <div className={`${renglon} mt-2 border-t border-line pt-3`}>
            <dt className="font-extrabold">Ingresos</dt>
            <dd className="font-extrabold">{MXN.format(totalIngresos)}</dd>
          </div>
          {ingresos.map(([n, v]) => (
            <div key={n} className={`${renglon} pl-4`}>
              <dt className="text-mute">{n}</dt>
              <dd>{MXN.format(v)}</dd>
            </div>
          ))}
          <div className={`${renglon} mt-2 border-t border-line pt-3`}>
            <dt className="font-extrabold">Egresos</dt>
            <dd className="font-extrabold">{MXN.format(totalEgresos)}</dd>
          </div>
          {egresos.map(([n, v]) => (
            <div key={n} className={`${renglon} pl-4`}>
              <dt className="flex items-center gap-1.5 text-mute">
                {n}
                <Paperclip size={13} aria-label="con comprobante" className="shrink-0 text-blue" />
              </dt>
              <dd>{MXN.format(v)}</dd>
            </div>
          ))}
          <div className="mt-3 flex items-baseline justify-between gap-4 rounded-xl bg-[#132c4b] px-4 py-3 text-white">
            <dt className="font-extrabold">Saldo en banco al cierre</dt>
            <dd className="text-xl font-extrabold">{MXN.format(saldoInicial + totalIngresos - totalEgresos)}</dd>
          </div>
        </dl>
        <figcaption className="mt-3 flex items-center gap-2 text-xs text-mute">
          <Paperclip size={13} aria-hidden className="shrink-0 text-blue" />
          Cada egreso abre su factura. Cifras de ejemplo.
        </figcaption>
      </div>
    </figure>
  );
}

export default async function Empresa({ searchParams }: { searchParams: Promise<{ enviado?: string; error?: string }> }) {
  const { enviado, error } = await searchParams;

  return (
    <main>
      <header className={`${ancho} flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4 pr-20`}>
        <Link href="/" className="flex items-center gap-3">
          <Image src="/logo.png" alt="" width={44} height={53} priority className="h-[46px] w-[38px]" />
          <span className="leading-tight">
            <span className="block text-2xl font-extrabold tracking-tight">Condomia</span>
            <span className="block text-xs font-semibold text-mute">Administración de condominios</span>
          </span>
        </Link>
        <nav aria-label="Secciones" className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold">
          <a href="#servicios" className="hidden hover:underline lg:inline">Servicios</a>
          <a href="#proceso" className="hidden hover:underline lg:inline">Cómo trabajamos</a>
          <Link href="/plataforma" className="hidden hover:underline md:inline">La aplicación</Link>
          <a href="#preguntas" className="hidden hover:underline lg:inline">Preguntas</a>
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl border border-navy bg-surface px-4">Entrar a la aplicación</Link>
          <a href="#contacto" className="hidden min-h-11 items-center rounded-xl bg-orange px-4 font-extrabold text-[#132c4b] sm:inline-flex">Pedir propuesta</a>
        </nav>
      </header>

      <section className="relative isolate overflow-hidden border-y border-line">
        {/* El mismo fondo de la landing de la aplicación: dos fotos que se alternan con un acercamiento lento */}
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
          <div className="absolute inset-0 bg-[#132c4b]/75" />
        </div>
        <div className={`${ancho} grid items-center gap-10 py-12 text-white md:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14`}>
          <div>
            <p className="font-semibold text-[#ffb877]">Administración de condominios en Querétaro</p>
            <h1 className="mt-2 text-[2.6rem] leading-[1.02] text-white sm:text-6xl lg:text-[4.25rem]">Administramos tu condominio con las cuentas a la vista.</h1>
            <p className="mt-5 max-w-xl text-lg text-[#e8eef5]">
              Cobramos las cuotas, pagamos a los proveedores, cuidamos las instalaciones y preparamos las asambleas. El comité revisa cada
              peso cuando quiere, sin esperar a que le manden un informe.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#contacto" className={principal}>Pedir propuesta</a>
              <a href={CONTACTO.whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${botonBase} bg-white text-[#132c4b]`}>Escribir por WhatsApp</a>
            </div>
            <p className="mt-6 text-sm text-[#e8eef5]">
              ¿Ya vives en un condominio que administramos?{" "}
              <Link href="/login" className="font-extrabold text-white underline">Entra a tu cuenta</Link>
            </p>
          </div>
          <div className="pb-3 pr-3">
            <InformeEjemplo />
          </div>
        </div>
      </section>

      <section aria-labelledby="t-compromisos" className={`${ancho} py-14 md:py-20`}>
        <h2 id="t-compromisos" className="max-w-3xl text-3xl md:text-5xl">Cuatro cosas que puedes comprobar tú mismo.</h2>
        <p className="mt-3 max-w-2xl text-mute md:text-lg">
          Todas las administradoras prometen transparencia. Nosotros te damos acceso para que la verifiques sin preguntarnos.
        </p>
        <ul className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-2">
          {COMPROMISOS.map((c) => (
            <li key={c.titulo} className="flex gap-4 border-t border-navy pt-5">
              <FileCheck2 size={26} aria-hidden className="mt-0.5 shrink-0 text-orange-dark" />
              <div>
                <h3 className="text-xl">{c.titulo}</h3>
                <p className="mt-1 text-mute">{c.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="servicios" aria-labelledby="t-servicios" className="scroll-mt-4 border-y border-line bg-surface">
        <div className={`${ancho} py-14 md:py-20`}>
          <h2 id="t-servicios" className="text-3xl md:text-5xl">Lo que hacemos por tu condominio</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {SERVICIOS.map((s) => {
              const Icono = ICONOS[s.icono] ?? Check;
              return (
                <div key={s.titulo} className="rounded-2xl border border-line bg-bg p-6">
                  <Icono size={28} className="text-blue" />
                  <h3 className="mt-3 text-xl">{s.titulo}</h3>
                  <p className="mt-1 text-sm text-mute">{s.texto}</p>
                  <ul className="mt-4 space-y-2 text-sm">
                    {s.puntos.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-orange-dark" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="proceso" aria-labelledby="t-proceso" className={`${ancho} scroll-mt-4 py-14 md:py-20`}>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 id="t-proceso" className="text-3xl md:text-5xl">Cómo recibimos un condominio</h2>
            <p className="mt-3 text-mute md:text-lg">
              Cambiar de administrador da miedo porque casi siempre se pierde información en el camino. Por eso lo primero es recibir las
              cuentas por escrito, y lo dejamos a la vista del comité.
            </p>
            <div className="mt-6 rounded-2xl border border-line bg-surface p-5">
              <h3 className="text-lg">Lo que pedimos en la entrega</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {["Saldos y estados de cuenta del banco", "Relación de adeudos por casa", "Contratos y pagos pendientes a proveedores", "Actas, reglamento y padrón de propietarios", "Llaves, accesos e inventario de áreas comunes"].map((x) => (
                  <li key={x} className="flex items-start gap-2">
                    <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-orange-dark" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ol className="space-y-0">
            {PROCESO.map((p, i) => (
              <li key={p.titulo} className="grid grid-cols-[3rem_1fr] gap-4 border-t border-navy py-5 last:border-b">
                <span aria-hidden className="text-4xl font-extrabold leading-none text-orange-dark tabular-nums">{i + 1}</span>
                <div>
                  <h3 className="text-xl">{p.titulo}</h3>
                  <p className="mt-1 text-mute">{p.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="aplicacion" aria-labelledby="t-aplicacion" className="scroll-mt-4 bg-[#132c4b] text-white">
        <div className={`${ancho} py-14 md:py-20`}>
          <div className="grid items-end gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="font-semibold text-[#ffb877]">Nuestra propia aplicación</p>
              <h2 id="t-aplicacion" className="mt-1 text-3xl text-white md:text-5xl">SAC Condomia: el condominio entero en el celular.</h2>
              <p className="mt-4 max-w-2xl text-[#d9e3ee] md:text-lg">
                No rentamos un sistema ajeno: lo hicimos nosotros para administrar mejor. Residentes, vigilancia, comité y administración
                trabajan sobre la misma información, cada quien con su vista.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <Link href="/plataforma" className={`${botonBase} bg-orange text-[#132c4b]`}>Conocer la aplicación</Link>
              <Link href="/login" className={`${botonBase} border border-white/60 text-white`}>Iniciar sesión</Link>
            </div>
          </div>

          <div className="mt-10 rounded-2xl bg-bg p-4 text-navy sm:p-6">
            <PestanasRol />
          </div>

          <ul className="mt-8 grid gap-x-8 gap-y-2 text-sm text-[#d9e3ee] sm:grid-cols-2 lg:grid-cols-3">
            {MODULOS.map((m) => (
              <li key={m} className="flex items-center gap-2 border-b border-white/15 py-2">
                <Check size={16} aria-hidden className="shrink-0 text-[#ffb877]" />
                {m}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-[#d9e3ee]">
            ¿Ya tienes administrador o eres administradora? La aplicación también se contrata por separado.{" "}
            <Link href="/plataforma#planes" className="font-extrabold text-white underline">Ver planes</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="t-quien" className={`${ancho} py-14 md:py-20`}>
        <h2 id="t-quien" className="text-3xl md:text-5xl">Con quién trabajamos</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {PARA_QUIEN.map((p) => (
            <div key={p.titulo} className="border-l-4 border-orange pl-5">
              <h3 className="text-xl">{p.titulo}</h3>
              <p className="mt-1 text-mute">{p.texto}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="preguntas" aria-labelledby="t-preguntas" className="scroll-mt-4 border-y border-line bg-surface">
        <div className={`${ancho} grid gap-8 py-14 md:py-20 lg:grid-cols-[0.7fr_1.3fr]`}>
          <h2 id="t-preguntas" className="text-3xl md:text-5xl">Lo que nos preguntan los comités</h2>
          <div>
            {PREGUNTAS.map((p) => (
              <details key={p.pregunta} className="group border-t border-navy py-4 last:border-b">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-lg font-extrabold [&::-webkit-details-marker]:hidden">
                  {p.pregunta}
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border border-navy text-xl leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
                </summary>
                <p className="mt-2 max-w-2xl text-mute">{p.respuesta}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="contacto" aria-labelledby="t-contacto" className={`${ancho} scroll-mt-4 py-14 md:py-20`}>
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 id="t-contacto" className="text-3xl md:text-5xl">Pide una propuesta para tu condominio</h2>
            <p className="mt-3 max-w-xl text-mute md:text-lg">
              Cuéntanos de cuántas casas o departamentos es y te buscamos para agendar el diagnóstico. La propuesta llega por escrito, con
              servicios y honorarios detallados.
            </p>
            <dl className="mt-8 space-y-4">
              <div>
                <dt className="text-sm font-semibold text-mute">WhatsApp</dt>
                <dd><a href={CONTACTO.whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-xl font-extrabold underline">{CONTACTO.whatsappVisible}</a></dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-mute">Correo</dt>
                <dd><a href={`mailto:${CONTACTO.correo}`} className="break-all text-xl font-extrabold underline">{CONTACTO.correo}</a></dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-mute">Dónde estamos</dt>
                <dd className="text-xl font-extrabold">Querétaro, Qro.</dd>
              </div>
            </dl>
          </div>

          {enviado ? (
            <p role="status" className="self-start rounded-2xl border border-navy bg-green-soft p-6 text-lg font-semibold">
              Recibimos tu solicitud. Te buscamos pronto para agendar el diagnóstico.
            </p>
          ) : (
            <form action={solicitarPropuesta} className="space-y-4 rounded-2xl border border-navy bg-surface p-5 sm:p-7">
              {error && (
                <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
                  No se envió la solicitud. Revisa que el nombre, el correo y el condominio estén completos e inténtalo de nuevo.
                </p>
              )}
              <label className="block text-sm font-semibold">
                Tu nombre
                <input name="nombre" required minLength={2} maxLength={120} autoComplete="name" className={campo} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Correo
                  <input name="correo" type="email" required maxLength={160} autoComplete="email" className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Teléfono <span className="font-normal text-mute">(opcional)</span>
                  <input name="telefono" type="tel" maxLength={30} autoComplete="tel" className={campo} />
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
                <label className="block text-sm font-semibold">
                  Condominio
                  <input name="condominio" required minLength={2} maxLength={100} className={campo} />
                </label>
                <label className="block text-sm font-semibold">
                  Unidades
                  <input name="unidades" type="number" inputMode="numeric" min={1} max={100000} className={campo} />
                </label>
              </div>
              <div aria-hidden className="absolute -left-[9999px]">
                <label>
                  Sitio web
                  <input name="sitio" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <p className="text-xs text-mute">
                Usamos estos datos solo para contactarte. Consulta el <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
              </p>
              <button className={`${principal} w-full`}>Pedir propuesta</button>
            </form>
          )}
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className={`${ancho} flex flex-wrap items-start justify-between gap-6 py-8 text-sm`}>
          <div>
            <p className="text-lg font-extrabold">Condomia</p>
            <p className="text-mute">Administración de condominios, una empresa de TGE Consulting.</p>
          </div>
          <nav aria-label="Enlaces" className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
            <Link href="/plataforma" className="underline">Aplicación SAC Condomia</Link>
            <Link href="/login" className="underline">Iniciar sesión</Link>
            <Link href="/terminos" className="underline">Términos y condiciones</Link>
            <Link href="/privacidad" className="underline">Aviso de privacidad</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
