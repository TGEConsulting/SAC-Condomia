export function Tarjeta({
  titulo,
  children,
  id,
  principal,
}: {
  titulo?: string;
  children: React.ReactNode;
  id?: string;
  /** El título es el encabezado principal de la pantalla (h1) en vez de un h2. */
  principal?: boolean;
}) {
  const Titulo = principal ? "h1" : "h2";
  return (
    <section id={id} className="scroll-mt-[calc(6rem+env(safe-area-inset-top))] border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)] sm:p-5">
      {titulo && <Titulo className="mb-3 text-lg">{titulo}</Titulo>}
      {children}
    </section>
  );
}
