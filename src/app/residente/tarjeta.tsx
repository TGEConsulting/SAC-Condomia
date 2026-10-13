export function Tarjeta({
  titulo,
  children,
}: {
  titulo?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)] sm:p-5">
      {titulo && <h2 className="mb-3 text-lg">{titulo}</h2>}
      {children}
    </section>
  );
}
