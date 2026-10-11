/** Foto con enlace a tamaño completo. `url` es un enlace firmado temporal. */
export function Miniatura({ url, alt }: { url?: string; alt: string }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} loading="lazy" className="mt-2 max-h-24 border-2 border-navy" />
    </a>
  );
}
