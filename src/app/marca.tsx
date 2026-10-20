import Image from "next/image";

/** Logo de SAC Condomia. `fondo` pone una base blanca para que se vea sobre encabezados oscuros. */
export function MarcaSAC({ ancho = 32, fondo = false, className = "" }: { ancho?: number; fondo?: boolean; className?: string }) {
  const alto = Math.round((ancho * 742) / 612);
  return (
    <Image
      src="/logo.png"
      alt="SAC Condomia"
      width={ancho}
      height={alto}
      quality={95}
      className={`shrink-0 object-contain ${fondo ? "rounded-lg bg-white p-1" : ""} ${className}`}
      style={{ width: ancho, height: alto }}
    />
  );
}
