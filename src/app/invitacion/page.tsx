"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Invitacion() {
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function aceptar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);
    const { error } = await createClient().rpc("aceptar_invitacion", {
      p_codigo: codigo.trim(),
    });
    setCargando(false);
    if (error) {
      setError("El código es inválido, ya se usó o venció.");
      return;
    }
    router.push("/seleccionar-condominio?cambiar=1");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form onSubmit={aceptar} className="w-full max-w-sm space-y-5">
        <h1 className="text-3xl">Aceptar invitación</h1>
        <p className="text-mute">
          Escribe el código que te dio tu administrador. Es de un solo uso y vale 30 días.
        </p>
        <label className="block text-sm font-semibold">
          Código de invitación
          <input
            required
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            placeholder="48K7R2AB"
            maxLength={24}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "error-invitacion" : undefined}
            className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3 font-mono text-base font-normal tracking-widest"
          />
        </label>
        {error && (
          <p id="error-invitacion" role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
            {error}
          </p>
        )}
        <button
          disabled={cargando}
          className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
        >
          {cargando ? "Validando…" : "Aceptar invitación"}
        </button>
        <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center text-sm text-mute underline">
          Volver
        </Link>
      </form>
    </main>
  );
}
