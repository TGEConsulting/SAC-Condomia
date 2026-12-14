/** Foto con enlace a tamaño completo; si el archivo es un PDF, un enlace para abrirlo. `url` es un enlace firmado temporal. */
export function Miniatura({ url, alt }: { url?: string; alt: string }) {
  if (!url) return null;
  if (/\.pdf(\?|$)/i.test(url))
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${alt} (PDF)`} className="mt-2 inline-flex min-h-11 items-center border-2 border-navy bg-surface px-3 text-sm font-extrabold">
        Ver PDF
      </a>
    );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} loading="lazy" className="mt-2 max-h-24 border-2 border-navy" />
    </a>
  );
}
