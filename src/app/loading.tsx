export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[40vh] items-center justify-center">
      <p className="border-2 border-navy bg-surface px-4 py-2 font-semibold">Cargando…</p>
    </div>
  );
}
