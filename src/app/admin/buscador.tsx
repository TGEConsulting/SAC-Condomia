"use client";

import { useRouter } from "next/navigation";
import { CommandPalette, type Comando } from "@/components/tge";
import { moduloDeRuta } from "@/lib/modulos";
import { enMenu, ITEMS } from "./menu";

/**
 * Paleta de comandos del administrador (TGE UI): Ctrl + K, o el botón «Buscar» de la barra superior,
 * para ir a cualquier sección sin recorrer el menú. Ofrece las mismas secciones que el menú,
 * sin las de módulos apagados en este condominio.
 */
export function Buscador({ apagados, varios }: { apagados: string[]; varios?: boolean }) {
  const router = useRouter();
  const ir = (href: string) => () => router.push(href);
  const comandos: Comando[] = ITEMS.filter((i) => {
    const m = moduloDeRuta(i.href);
    return (!m || !apagados.includes(m)) && enMenu(i.href, apagados);
  }).map((i) => ({ id: i.href, etiqueta: i.etiqueta, grupo: i.grupo, accion: ir(i.href) }));
  comandos.push({ id: "/admin/notificaciones", etiqueta: "Notificaciones", grupo: "General", accion: ir("/admin/notificaciones") });
  if (varios) comandos.push({ id: "/admin/consolidado", etiqueta: "Mis condominios", grupo: "General", accion: ir("/admin/consolidado") });
  return <CommandPalette comandos={comandos} boton className="hidden md:inline-flex" />;
}
