import Link from "next/link";
import Image from "next/image";

/** Barra superior del sitio de Condomia; la comparten la portada de la empresa y la landing de la aplicación. */
export function Encabezado() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4 pr-20 sm:px-6 sm:pr-20">
      <Link href="/" className="flex items-center gap-3">
        <Image src="/logo.png" alt="" width={44} height={53} priority className="h-[46px] w-[38px]" />
        <span className="leading-tight">
          <span className="block text-2xl font-extrabold tracking-tight">Condomia</span>
          <span className="block text-xs font-semibold text-mute">Administración de condominios</span>
        </span>
      </Link>
      <nav aria-label="Secciones" className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold">
        <Link href="/#servicios" className="hidden hover:underline lg:inline">Servicios</Link>
        <Link href="/#proceso" className="hidden hover:underline lg:inline">Cómo trabajamos</Link>
        <Link href="/plataforma" className="hidden hover:underline md:inline">La aplicación</Link>
        <Link href="/#preguntas" className="hidden hover:underline lg:inline">Preguntas</Link>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl border border-navy bg-surface px-4">Entrar a la aplicación</Link>
        <Link href="/#contacto" className="hidden min-h-11 items-center rounded-xl bg-orange px-4 font-extrabold text-[#132c4b] sm:inline-flex">Pedir propuesta</Link>
      </nav>
    </header>
  );
}
