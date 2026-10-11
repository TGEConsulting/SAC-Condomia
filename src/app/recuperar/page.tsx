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
          <p className="bg-amber-soft p-3 text-sm font-semibold text-amber">
            Abre esta página desde el enlace que enviamos a tu correo.
          </p>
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
