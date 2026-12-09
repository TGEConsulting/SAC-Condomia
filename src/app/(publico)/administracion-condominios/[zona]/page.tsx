import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, FileCheck2 } from "lucide-react";
import { CONTACTO } from "../../contenido";
import { COMPROMISOS, PROCESO, SERVICIOS } from "../../empresa";
import { Encabezado } from "../../encabezado";
import { DatosZona } from "../../datos-estructurados";
import { ZONAS, rutaZona } from "../../zonas";

export const dynamicParams = false;
export function generateStaticParams() {
  return ZONAS.map((z) => ({ zona: z.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ zona: string }> }) {
  const { zona } = await params;
  const z = ZONAS.find((x) => x.slug === zona);
  if (!z) return {};
  const title = `Administración de condominios en ${z.nombre}, Querétaro | Condomia`;
  const description = `Administramos condominios en ${z.nombre}: cobranza, finanzas, mantenimiento, seguridad y asambleas, con cada gasto comprobado. Pide tu propuesta.`;
  return {
    title,
    description,
    alternates: { canonical: rutaZona(z.slug) },
    openGraph: { title, description, url: rutaZona(z.slug), siteName: "Condomia", locale: "es_MX", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Condomia: administración de condominios en Querétaro" }] },
  };
}

const ancho = "mx-auto w-full max-w-[1200px] px-5 sm:px-6";
const boton = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 font-extrabold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0";

export default async function PaginaZona({ params }: { params: Promise<{ zona: string }> }) {
  const { zona } = await params;
  const z = ZONAS.find((x) => x.slug === zona);
  if (!z) notFound();

  return (
    <main>
      <DatosZona nombre={z.nombre} ruta={rutaZona(z.slug)} />
      <Encabezado />

      <section className="bg-[#132c4b] text-white">
        <div className={`${ancho} py-12 md:py-20`}>
          <p className="text-sm text-[#d9e3ee]">
            <Link href="/" className="underline">Condomia</Link> / Zonas que atendemos / {z.nombre}
          </p>
          <h1 className="mt-4 max-w-4xl text-4xl text-white md:text-6xl">Administración de condominios en {z.nombre}</h1>
          <p className="mt-4 max-w-2xl text-lg text-[#e8eef5]">
            Atendemos condominios en {z.nombre}, {z.lugar}. Cobramos las cuotas, pagamos a los proveedores, cuidamos las instalaciones y
            preparamos las asambleas, con las cuentas a la vista del comité.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/#contacto" className={`${boton} bg-orange text-[#132c4b]`}>Pedir propuesta</Link>
            <a href={CONTACTO.whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${boton} bg-white text-[#132c4b]`}>Escribir por WhatsApp</a>
          </div>
        </div>
      </section>

      <section className={`${ancho} grid gap-10 py-14 md:py-20 lg:grid-cols-2`}>
        <div>
          <h2 className="text-3xl md:text-4xl">Lo que necesita un condominio en {z.nombre}</h2>
          <p className="mt-4 text-mute md:text-lg">{z.texto}</p>
          <p className="mt-4 text-mute md:text-lg">
            Trabajamos con nuestra propia aplicación,{" "}
            <Link href="/plataforma" className="font-extrabold text-navy underline">SAC Condomia</Link>: residentes, vigilancia, comité y
            administración ven la misma información, cada quien con su vista.
          </p>
        </div>
        <ul className="space-y-5">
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

      <section className="border-y border-line bg-surface">
        <div className={`${ancho} py-14 md:py-20`}>
          <h2 className="text-3xl md:text-4xl">Servicios de administración en {z.nombre}</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {SERVICIOS.map((s) => (
              <div key={s.titulo} className="rounded-2xl border border-line bg-bg p-6">
                <h3 className="text-xl">{s.titulo}</h3>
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
            ))}
          </div>
        </div>
      </section>

      <section className={`${ancho} py-14 md:py-20`}>
        <h2 className="text-3xl md:text-4xl">Cómo empezamos con tu condominio</h2>
        <ol className="mt-8 grid gap-x-8 md:grid-cols-2 lg:grid-cols-5">
          {PROCESO.map((p, i) => (
            <li key={p.titulo} className="border-t border-navy py-5">
              <span aria-hidden className="text-3xl font-extrabold text-orange-dark tabular-nums">{i + 1}</span>
              <h3 className="mt-1 text-lg">{p.titulo}</h3>
              <p className="mt-1 text-sm text-mute">{p.texto}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-4 rounded-2xl bg-[#132c4b] p-6 text-white md:p-8">
          <p className="flex-1 text-xl font-extrabold md:text-2xl">¿Tu condominio está en {z.nombre}? Te hacemos una propuesta por escrito.</p>
          <Link href="/#contacto" className={`${boton} bg-orange text-[#132c4b]`}>Pedir propuesta</Link>
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className={`${ancho} py-8 text-sm`}>
          <p className="font-extrabold">También atendemos</p>
          <nav aria-label="Otras zonas" className="mt-2 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
            {ZONAS.filter((x) => x.slug !== z.slug).map((x) => (
              <Link key={x.slug} href={rutaZona(x.slug)} className="underline">Administración de condominios en {x.nombre}</Link>
            ))}
          </nav>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-mute">
            <Link href="/" className="underline">Condomia</Link>
            <Link href="/plataforma" className="underline">Aplicación SAC Condomia</Link>
            <Link href="/terminos" className="underline">Términos y condiciones</Link>
            <Link href="/privacidad" className="underline">Aviso de privacidad</Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
