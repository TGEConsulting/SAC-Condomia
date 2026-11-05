"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Recuperar() {
  const router = useRouter();
  const [listo, setListo] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "PASSWORD_RECOVERY" || evento === "SIGNED_IN") setListo(true);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setListo(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const [correo, setCorreo] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    const p = new URLSearchParams(location.hash.replace(/^#/, "") || location.search);
    const q = new URLSearchParams(location.search);
    const desc = p.get("error_description") ?? q.get("error_description");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la URL del navegador tras montar
    if (desc) setMotivo(/expired|invalid/i.test(desc) ? "El enlace venció o ya se usó." : "No se pudo validar el enlace.");
  }, []);

  async function reenviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const { error } = await createClient().auth.resetPasswordForEmail(correo, { redirectTo: `${location.origin}/recuperar` });
    if (error) setError("No se pudo enviar el enlace. Intenta de nuevo en unos minutos.");
    else setEnviado(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
      return;
    }
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setError("No se pudo actualizar la contraseña. Solicita un enlace nuevo.");
      return;
    }
    setGuardado(true);
    setTimeout(() => router.push("/seleccionar-condominio"), 1200);
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={guardar} className="w-full max-w-sm space-y-5">
        <h1 className="text-3xl">Nueva contraseña</h1>
        {!listo ? (
          <div className="space-y-4">
            <p className="bg-amber-soft p-3 text-sm font-semibold text-amber">
              {motivo || "Abre esta página desde el enlace que enviamos a tu correo."} Abre el enlace en el mismo navegador y dispositivo desde donde lo pediste. Si no funciona, pide uno nuevo aquí.
            </p>
            {enviado ? (
              <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
                Te enviamos un enlace nuevo. Ábrelo en este mismo navegador.
              </p>
            ) : (
              <div className="space-y-3">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Tu correo"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  className="min-h-11 w-full border-2 border-navy bg-surface px-3"
                />
                {error && (
                  <p role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
                    {error}
                  </p>
                )}
                <button type="button" onClick={reenviar} disabled={!correo} className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-[#132c4b] disabled:opacity-60">
                  Enviarme un enlace nuevo
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <label className="block">
              <span className="text-sm font-semibold">Contraseña nueva (8 caracteres o más, con letras y números)</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3"
              />
            </label>
            {error && (
              <p role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
                {error}
              </p>
            )}
            {guardado && (
              <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
                Contraseña actualizada. Entrando…
              </p>
            )}
            <button className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]">
              Guardar contraseña
            </button>
          </>
        )}
      </form>
    </main>
  );
}
