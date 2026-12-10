"use client";

export function BotonImprimir({ children }: { children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija">
      {children}
    </button>
  );
}
