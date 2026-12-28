"use client";

import { EnlaceMenu as Link } from "../enlace-menu";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CalendarDays, CreditCard, Ellipsis, Layers, LayoutDashboard, TriangleAlert, Wallet, X } from "lucide-react";
import { moduloDeRuta } from "@/lib/modulos";
import { enMenu, GRUPOS, ITEMS, seccionActiva, type Grupo } from "./menu";
import { tipoPestana, useDeslizarPestanas } from "../deslizar";
import { useAtraparFoco } from "@/lib/atrapar-foco";

const PRINCIPALES = [
  { href: "/admin", etiqueta: "Resumen", icono: LayoutDashboard },
  { href: "/admin/cobranza", etiqueta: "Cobranza", icono: CreditCard },
  { href: "/admin/incidencias", etiqueta: "Incidencias", icono: TriangleAlert },
  { href: "/admin/servicios", etiqueta: "Programa", icono: CalendarDays },
];

/** El Presidente aprueba y paga los gastos: los tiene en la barra en lugar de Programa, que queda en «Más». */
const DEL_PRESIDENTE = PRINCIPALES.map((i) => (i.href === "/admin/servicios" ? { href: "/admin/gastos", etiqueta: "Gastos", icono: Wallet } : i));

/** Barra inferior del administrador en celular: los módulos más usados y «Más» con todos los demás. */
export function BarraInferior({ apagados = [], varios = false, presidente = false }: { apagados?: string[]; varios?: boolean; presidente?: boolean }) {
  const ruta = usePathname();
  const [mas, setMas] = useState(false);
  const hoja = useRef<HTMLDivElement>(null);
  useAtraparFoco(hoja, mas);
  const habilitado = (href: string) => {
    const m = moduloDeRuta(href);
    return !m || !apagados.includes(m);
  };
  const principales = (presidente && habilitado("/admin/gastos") ? DEL_PRESIDENTE : PRINCIPALES).filter((i) => habilitado(i.href));
  const todos = [...(varios ? [{ href: "/admin/consolidado", etiqueta: "Mis condominios", icono: Layers, grupo: "General" as Grupo }] : []), ...ITEMS.filter((i) => habilitado(i.href) && enMenu(i.href, apagados))];
  const activo = (href: string) => seccionActiva(href, ruta, apagados);
  const enPrincipales = principales.some((i) => activo(i.href));
  const indiceActivo = principales.findIndex((i) => activo(i.href));
  // En teléfono, deslizar con el dedo pasa entre los módulos principales de la barra.
  useDeslizarPestanas(principales.map((i) => i.href), indiceActivo, true);

  // Al navegar se cierra la hoja «Más».
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se cierra al cambiar de ruta
    setMas(false);
  }, [ruta]);

  // Con la hoja «Más» abierta, la página de atrás no se desplaza.
  useEffect(() => {
    if (!mas) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setMas(false);
    document.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = antes;
      document.removeEventListener("keydown", tecla);
    };
  }, [mas]);

  return (
    <>
      <nav
        aria-label="Módulos principales"
        style={{ gridTemplateColumns: `repeat(${principales.length + 1}, minmax(0, 1fr))`, viewTransitionName: "barra-inferior" }}
        className="fixed inset-x-0 bottom-0 z-40 grid overflow-hidden rounded-t-2xl border-t border-borde-barra bg-barra text-sobre-barra shadow-[0_-4px_16px_rgb(19_44_75/0.12)] md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        {principales.map(({ href, etiqueta, icono: Icono }, i) => (
          <Link key={href} href={href} transitionTypes={tipoPestana(i, indiceActivo)} aria-current={activo(href) ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 touch-manipulation text-xs font-bold ${activo(href) ? "bg-green text-tinta-fija" : "active:bg-track"}`}>
            <Icono size={20} />
            {etiqueta}
          </Link>
        ))}
        <button type="button" onClick={() => setMas(true)} aria-expanded={mas} aria-haspopup="dialog" aria-current={!enPrincipales ? "true" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 touch-manipulation text-xs font-bold ${!enPrincipales ? "bg-green text-tinta-fija" : "active:bg-track"}`}>
          <Ellipsis size={20} />
          Más
        </button>
      </nav>

      {mas && (
        <div role="dialog" aria-modal="true" aria-label="Todos los módulos" className="fixed inset-0 z-50 flex items-end bg-black/60 md:hidden" onClick={() => setMas(false)}>
          <div ref={hoja} className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl border-2 border-navy bg-surface p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Todos los módulos</h2>
              <button type="button" autoFocus onClick={() => setMas(false)} aria-label="Cerrar" className="grid size-11 place-items-center">
                <X size={20} />
              </button>
            </div>
            {GRUPOS.map((grupo) => {
              const delGrupo = todos.filter((i) => i.grupo === grupo);
              if (!delGrupo.length) return null;
              return (
                <div key={grupo} role="group" aria-label={grupo} className="mt-3 first:mt-0">
                  {grupo !== "General" && <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-mute">{grupo}</h3>}
                  <div className="grid grid-cols-3 gap-2">
                    {delGrupo.map(({ href, etiqueta, icono: Icono }) => (
                      <Link key={href} href={href} aria-current={activo(href) ? "page" : undefined} className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-lg border border-navy p-2 text-center text-xs font-bold touch-manipulation ${activo(href) ? "bg-green text-tinta-fija" : "bg-bg active:bg-track"}`}>
                        <Icono size={22} />
                        {etiqueta}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
