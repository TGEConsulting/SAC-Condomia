import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * Enlace para las pantallas con sesión: pide la pantalla al tocarla, no antes.
 * Con la precarga de Next, cada enlace a la vista (menús, tarjetas, filtros, renglones) le pedía su pantalla al servidor
 * aunque nadie la abriera, y eso se llevaba buena parte del procesamiento de Vercel.
 * Las páginas públicas siguen usando next/link: casi todas son fijas y su precarga no gasta procesamiento.
 */
export function Enlace(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  return <Link {...props} prefetch={false} />;
}
