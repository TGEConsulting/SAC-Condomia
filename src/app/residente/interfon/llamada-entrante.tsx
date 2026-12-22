"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { buttonVariants } from "@/components/tge";
import { COLUMNAS_LLAMADA, MARGEN_TARDE_MS, type Llamada } from "@/lib/interfon";
import { ResponderLlamada } from "./responder";

const CADA_MS = 8000;

/**
 * Con Condomia abierta, la llamada de la caseta aparece encima de cualquier pantalla del residente. La notificación la trae
 * al momento (mensaje de public/sw.js); sin avisos encendidos, se consulta cada 8 segundos. Todavía sin timbre: solo vibra.
 */
export function LlamadaEntrante({ condominioId, unidad }: { condominioId: string; unidad: string }) {
  const ruta = usePathname();
  const [llamada, setLlamada] = useState<Llamada | null>(null);
  const [cerradas, setCerradas] = useState<string[]>([]);
  const [respondida, setRespondida] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    // Incluye la que acaba de vencer: quien tardó en entrar a la app todavía puede responder.
    const { data, error } = await createClient()
      .from("interfon_llamadas")
      .select(COLUMNAS_LLAMADA)
      .eq("condominio_id", condominioId)
      .eq("unidad", unidad)
      .in("estado", ["llamando", "sin_respuesta"])
      .gte("expira_en", new Date(Date.now() - MARGEN_TARDE_MS).toISOString())
      .order("creado_en", { ascending: false })
      .limit(1);
    if (!error) setLlamada((data?.[0] as Llamada | undefined) ?? null);
  }, [condominioId, unidad]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consulta inicial al abrir la aplicación
    void cargar();
    const reloj = setInterval(() => void cargar(), CADA_MS);
    const alMensaje = (e: MessageEvent) => {
      if (e.data?.tipo === "interfon") void cargar();
    };
    document.addEventListener("visibilitychange", cargar);
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", cargar);
      navigator.serviceWorker?.removeEventListener("message", alMensaje);
    };
  }, [cargar]);

  const id = llamada?.id;
  const oculta = !id || cerradas.includes(id) || ruta === `/residente/interfon/${id}`;
  useEffect(() => {
    if (id && !oculta) navigator.vibrate?.([400, 200, 400]);
  }, [id, oculta]);

  // La respuesta se deja ver unos segundos antes de quitar la hoja.
  useEffect(() => {
    if (!respondida) return;
    const reloj = setTimeout(() => setCerradas((c) => [...c, respondida]), 3000);
    return () => clearTimeout(reloj);
  }, [respondida]);

  if (!llamada || oculta) return null;
  return (
    <div data-no-swipe className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60">
      <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-llamada" className="hoja-sube max-h-[90dvh] w-full max-w-[420px] space-y-3 overflow-y-auto rounded-t-2xl border-2 border-navy bg-bg p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <h2 id="titulo-llamada" className="text-lg">Llaman de la caseta</h2>
        <ResponderLlamada key={llamada.id} id={llamada.id} visitante={llamada.visitante} motivo={llamada.motivo} estado={llamada.estado} abierta alResponder={() => setRespondida(llamada.id)} />
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/residente/interfon/${llamada.id}`} className={buttonVariants({ variant: "secondary" })}>
            Escribir
          </Link>
          <button type="button" onClick={() => setCerradas((c) => [...c, llamada.id])} className={buttonVariants({ variant: "ghost" })}>
            Cerrar
          </button>
        </div>
      </section>
    </div>
  );
}
