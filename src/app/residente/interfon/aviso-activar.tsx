"use client";

import { Enlace as Link } from "@/app/enlace";
import { useEffect, useState } from "react";
import { BellRing, ChevronRight } from "lucide-react";
import { appCelular, avisosAceptados } from "../app-celular";
import { admiteAvisos, avisosActivos } from "../push-cliente";

/**
 * Franja fija bajo el encabezado del chat, solo mientras este teléfono no tenga los avisos encendidos.
 * Sin avisos, la llamada de la caseta no suena con Condomia cerrada: por eso no puede quedar escondida en el historial.
 */
export function AvisoActivar() {
  const [apagados, setApagados] = useState(false);

  useEffect(() => {
    const revisar = async () => {
      const app = appCelular();
      if (app) {
        const estado = await app.estado().catch(() => null);
        // En la app no basta el permiso: hasta tocar "Activar", el celular no queda registrado.
        return setApagados(!estado?.avisos || !avisosAceptados());
      }
      if (!admiteAvisos()) return setApagados(false); // este navegador no los admite: no hay nada que activar aquí
      setApagados(!(await avisosActivos().catch(() => true)));
    };
    void revisar();
    document.addEventListener("visibilitychange", revisar);
    return () => document.removeEventListener("visibilitychange", revisar);
  }, []);

  if (!apagados) return null;
  return (
    <Link
      href="/residente/interfon/llamadas"
      className="flex min-h-12 touch-manipulation items-center gap-3 bg-amber-soft px-4 py-2 text-sm text-navy active:brightness-95 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue"
    >
      <BellRing size={20} aria-hidden className="shrink-0 text-orange" />
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">Activa los avisos de llamadas</span>
        <span className="block">Sin ellos, no te suena cuando llama la caseta.</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0" />
    </Link>
  );
}
