"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la URL del navegador tras montar
    if (new URLSearchParams(location.search).has("expirada")) setAviso("Tu sesión se cerró automáticamente después de 24 horas. Inicia sesión de nuevo.");
  }, []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    setCargando(true);
    const { error } = await createClient().auth.signInWithPassword({
      email,
      password,
    });
    setCargando(false);
    if (error) {
      setError("Correo o contraseña incorrectos.");
      return;
    }
    router.push("/seleccionar-condominio");
    router.refresh();
  }

  async function recuperar() {
    setError("");
    setAviso("");
    if (!email) {
      setError("Escribe tu correo para enviarte el enlace.");
      return;
    }
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/recuperar`,
    });
    if (error) setError("No se pudo enviar el enlace. Intenta de nuevo.");
    else setAviso("Te enviamos un enlace para restablecer tu contraseña.");
  }

  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <section className="flex flex-col justify-between bg-[#132c4b] p-10 text-white">
        <div className="flex items-center gap-3">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-white p-1.5">
            <Image src="/logo.png" alt="" width={48} height={58} priority />
          </span>
          <p className="text-xl font-extrabold">SAC Condomia</p>
        </div>
        <div>
          <h1 className="text-4xl md:text-5xl">Tu condominio, bajo control.</h1>
          <p className="mt-4 max-w-md text-[#a9b6c9]">
            Visitas, paquetería, incidencias y cobranza en un solo lugar.
          </p>
        </div>
        <p className="text-sm text-[#a9b6c9]">Una solución de TGE Consulting</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={entrar} className="w-full max-w-sm space-y-5">
          <h2 className="text-3xl">Iniciar sesión</h2>

          <label className="block">
            <span className="text-sm font-semibold">Correo</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">Contraseña</span>
            <input
              type="password"
              required
              autoComplete="current-password"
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
          {aviso && (
            <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
              {aviso}
            </p>
          )}

          <button
            disabled={cargando}
            className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
          >
            {cargando ? "Entrando…" : "Entrar"}
          </button>

          <div className="flex justify-between text-sm">
            <button type="button" onClick={recuperar} className="font-semibold underline">
              ¿Olvidaste tu contraseña?
            </button>
            <Link href="/" className="text-mute underline">
              Volver
            </Link>
          </div>
          <p className="text-sm">
            ¿Tienes un código de invitación?{" "}
            <Link href="/registro" className="font-semibold underline">
              Crea tu cuenta
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
