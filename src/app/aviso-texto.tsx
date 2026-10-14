/** Muestra el texto de un aviso guardado como líneas simples: «# » título, «## » sección, «- » viñeta, el resto párrafo. */
export function AvisoTexto({ contenido }: { contenido: string }) {
  const bloques: React.ReactNode[] = [];
  let viñetas: string[] = [];
  const cerrar = () => {
    if (viñetas.length) {
      const items = viñetas;
      bloques.push(
        <ul key={`u${bloques.length}`} className="list-disc space-y-1 pl-6">
          {items.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>,
      );
      viñetas = [];
    }
  };
  for (const linea of contenido.split("\n")) {
    const l = linea.trim();
    if (!l) continue;
    if (l.startsWith("- ")) {
      viñetas.push(l.slice(2));
      continue;
    }
    cerrar();
    const k = bloques.length;
    if (l.startsWith("## ")) bloques.push(<h3 key={k} className="mt-4 text-base font-extrabold">{l.slice(3)}</h3>);
    else if (l.startsWith("# ")) bloques.push(<p key={k} className="text-center text-sm font-extrabold uppercase tracking-wide">{l.slice(2)}</p>);
    else bloques.push(<p key={k}>{l}</p>);
  }
  cerrar();
  return <div className="space-y-3 text-sm leading-relaxed">{bloques}</div>;
}
