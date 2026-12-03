export function Tarjeta({
  titulo,
  children,
  id,
}: {
  titulo?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)] sm:p-5">
      {titulo && <h2 className="mb-3 text-lg">{titulo}</h2>}
      {children}
    </section>
  );
}
