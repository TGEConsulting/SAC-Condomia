"use client";

import { useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";
import { entrarConHuella, huellaDisponible, llaveDeAqui, olvidarLlave } from "./llave";

/** En el inicio de sesión: solo sale donde ya se activó la huella. La contraseña sigue abajo, siempre. */
export function BotonHuella({ alEntrar, alFallar }: { alEntrar: () => void; alFallar: (texto: string) => void }) {
  const [sale, setSale] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (llaveDeAqui()) void huellaDisponible().then(setSale);
  }, []);

  async function entrar() {
    if (ocupado) return;
    alFallar("");
    setOcupado(true);
    const fallo = await entrarConHuella().catch(() => ({ texto: "No se pudo entrar con tu huella. Entra con tu contraseña.", quitada: false }));
    if (!fallo) return alEntrar();
    setOcupado(false);
    if (fallo.quitada) {
      olvidarLlave();
      setSale(false);
    }
    alFallar(fallo.texto);
  }

  if (!sale) return null;
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={entrar}
        disabled={ocupado}
        aria-busy={ocupado}
        className="flex min-h-14 w-full touch-manipulation items-center justify-center gap-3 border-2 border-navy bg-green px-6 py-3 text-lg font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
      >
        <Fingerprint size={26} aria-hidden /> {ocupado ? "Esperando tu huella…" : "Entrar con huella"}
      </button>
      <p className="flex items-center gap-3 text-sm text-mute before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">o con tu contraseña</p>
    </div>
  );
}
