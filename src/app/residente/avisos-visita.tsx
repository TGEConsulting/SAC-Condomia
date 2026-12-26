"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Ingreso = { id: string; titulo: string; cuerpo: string | null };
type Dentro = { id: string; visitante: string; unidad: string | null; ingreso_en: string };

// Títulos con los que la base de datos avisa que una visita entró (ver private.visitas_avisar).
const TITULOS_INGRESO = ["Visita en caseta", "Tu visita llegó"];
const CLAVE = "sac-residente-visita-sigue";
const POSPONER_MS = 2 * 60 * 60 * 1000; // «Sigue aquí» vuelve a preguntar en 2 horas
const CADA_MS = 30_000;
const boton = "min-h-11 w-full touch-manipulation border-2 border-navy font-extrabold active:brightness-95 disabled:opacity-60";

function pospuestas(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

function haceCuanto(iso: string) {
  const horas = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000);
  return horas < 24 ? `hace ${horas} horas` : `hace ${Math.floor(horas / 24)} día${horas < 48 ? "" : "s"}`;
}

/**
 * Caja que sube desde abajo en la aplicación del residente: avisa que una visita ingresó y,
 * cuando lleva 5 horas dentro sin salida registrada, pregunta si ya se fue.
 */
export function AvisosVisita({ userId, condominioId }: { userId: string; condominioId: string }) {
  const router = useRouter();
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [dentro, setDentro] = useState<Dentro[]>([]);
  const [ocupado, setOcupado] = useState("");
  const [fallo, setFallo] = useState("");

  const cargar = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const supabase = createClient();
    const [avisos, visitas] = await Promise.all([
      supabase
        .from("notificaciones")
        .select("id, titulo, cuerpo")
        .eq("user_id", userId)
        .eq("condominio_id", condominioId)
        .is("leida_en", null)
        .in("titulo", TITULOS_INGRESO)
        .gte("creado_en", new Date(Date.now() - 12 * 3_600_000).toISOString())
        .order("creado_en", { ascending: false })
        .limit(3),
      supabase.rpc("visitas_por_confirmar_salida", { p_condominio: condominioId }),
    ]);
    if (!avisos.error) setIngresos((avisos.data ?? []) as Ingreso[]);
    if (!visitas.error) {
      const p = pospuestas();
      const ahora = Date.now();
      setDentro(((visitas.data ?? []) as Dentro[]).filter((v) => !(p[v.id] > ahora)).slice(0, 2));
    }
  }, [userId, condominioId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consulta inicial al abrir la aplicación
    void cargar();
    const reloj = setInterval(() => void cargar(), CADA_MS);
    document.addEventListener("visibilitychange", cargar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", cargar);
    };
  }, [cargar]);

  async function entendido() {
    const ids = ingresos.map((i) => i.id);
    setOcupado("ingresos");
    setFallo("");
    const { error } = await createClient().from("notificaciones").update({ leida_en: new Date().toISOString() }).in("id", ids).eq("user_id", userId);
    setOcupado("");
    if (error) return setFallo("No se pudo cerrar el aviso. Intenta de nuevo.");
    setIngresos([]);
    router.refresh(); // actualiza el contador de la campana
  }

  async function yaSalio(id: string) {
    setOcupado(id);
    setFallo("");
    const { error } = await createClient().rpc("residente_confirma_salida", { p_visita: id });
    setOcupado("");
    if (error) return setFallo("No se pudo registrar la salida. Intenta de nuevo.");
    setDentro((lista) => lista.filter((v) => v.id !== id));
    router.refresh();
  }

  async function sigueAqui(id: string) {
    const p = pospuestas();
    const ahora = Date.now();
    for (const k of Object.keys(p)) if (p[k] < ahora) delete p[k];
    p[id] = ahora + POSPONER_MS;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(p));
    } catch {}
    setDentro((lista) => lista.filter((v) => v.id !== id));
    // La respuesta también se guarda: así la visita no se cierra a los 3 días como si nadie hubiera contestado.
    const { error } = await createClient().rpc("residente_visita_sigue", { p_visita: id });
    if (error) setFallo("No se pudo guardar tu respuesta. Abre Visitas y contesta otra vez.");
    else router.refresh();
  }

  if (!ingresos.length && !dentro.length && !fallo) return null;

  return (
    <section
      aria-label="Avisos de tus visitas"
      aria-live="polite"
      className="hoja-sube fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[35] mx-auto max-h-[70dvh] w-full max-w-[420px] space-y-3 overflow-y-auto overscroll-contain rounded-t-2xl border-2 border-navy bg-bg p-4 shadow-[0_-6px_20px_rgb(19_44_75/0.2)]"
    >
      {fallo && (
        <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
          {fallo}
        </p>
      )}

      {!!ingresos.length && (
        <div className="space-y-2 rounded-xl border-2 border-navy bg-green-soft p-3">
          {ingresos.map((i) => (
            <div key={i.id}>
              <p className="font-extrabold">{i.titulo}</p>
              {i.cuerpo && <p className="text-sm">{i.cuerpo}</p>}
            </div>
          ))}
          <button type="button" onClick={entendido} disabled={ocupado === "ingresos"} className={`${boton} bg-green text-tinta-fija`}>
            {ocupado === "ingresos" ? "Cerrando…" : "Entendido"}
          </button>
        </div>
      )}

      {dentro.map((v) => (
        <div key={v.id} className="space-y-2 rounded-xl border-2 border-navy bg-amber-soft p-3">
          <p className="font-extrabold">¿Ya salió {v.visitante}?</p>
          <p className="text-sm">
            Entró {haceCuanto(v.ingreso_en)} a la unidad {v.unidad ?? "—"} y la caseta no ha registrado su salida.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => yaSalio(v.id)} disabled={ocupado === v.id} className={`${boton} bg-green text-tinta-fija`}>
              {ocupado === v.id ? "Registrando…" : "Sí, ya salió"}
            </button>
            <button type="button" onClick={() => sigueAqui(v.id)} disabled={ocupado === v.id} className={`${boton} bg-surface`}>
              Sigue aquí
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
