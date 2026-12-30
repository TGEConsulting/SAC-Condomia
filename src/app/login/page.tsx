"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { BotonHuella } from "../huella/boton-entrar";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [sinConfirmar, setSinConfirmar] = useState(false);
  const [reenviando, setReenviando] = useState(false);

  useEffect(() => {
    const parametros = new URLSearchParams(location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la URL del navegador tras montar
    if (parametros.has("expirada")) setAviso("Tu sesión se cerró automáticamente por seguridad. Inicia sesión de nuevo.");
    else if (parametros.has("reintentar")) setAviso("No pudimos comprobar tu sesión. Vuelve a abrir la app en un momento o inicia sesión de nuevo.");
    else if (parametros.has("invitacion")) setAviso("Inicia sesión con tu cuenta y enseguida podrás escribir tu código de invitación.");
  }, []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    setSinConfirmar(false);
    setCargando(true);
    let error;
    try {
      ({ error } = await createClient().auth.signInWithPassword({ email, password }));
    } catch (e) {
      error = e;
    }
    setCargando(false);
    if (error) {
      const codigo = typeof error === "object" && error && "code" in error ? (error as { code?: string }).code : undefined;
      if (codigo === "email_not_confirmed") {
        setSinConfirmar(true);
        setError("Tu correo aún no está confirmado. Abre el enlace que te enviamos al crear tu cuenta o pide uno nuevo.");
      } else if (codigo === "invalid_credentials") {
        setError("Correo o contraseña incorrectos.");
      } else if (codigo === "over_request_rate_limit") {
        setError("Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
      } else if (isAuthRetryableFetchError(error) || !navigator.onLine) {
        setError("No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.");
      } else {
        setError("No se pudo iniciar sesión. Revisa tu correo y contraseña e inténtalo de nuevo.");
      }
      return;
    }
    pasar();
  }

  function pasar() {
    router.push(new URLSearchParams(location.search).has("invitacion") ? "/invitacion" : "/seleccionar-condominio");
    router.refresh();
  }

  function falloHuella(texto: string) {
    setAviso("");
    setSinConfirmar(false);
    setError(texto);
  }

  async function reenviarConfirmacion() {
    if (reenviando || !email) return;
    setReenviando(true);
    const { error } = await createClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: `${location.origin}/login` } });
    setReenviando(false);
    setSinConfirmar(false);
    if (error) {
      setError(error.code === "over_email_send_rate_limit" ? "Se alcanzó el límite de correos. Espera unos minutos e inténtalo de nuevo." : "No se pudo reenviar el correo de confirmación. Intenta de nuevo.");
    } else {
      setError("");
      setAviso("Te enviamos de nuevo el correo de confirmación. Abre el enlace y después inicia sesión.");
    }
  }

  async function recuperar() {
    setError("");
    setAviso("");
    setSinConfirmar(false);
    if (!email) {
      setError("Escribe tu correo para enviarte el enlace.");
      return;
    }
    if (enviando) return;
    setEnviando(true);
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/recuperar`,
    });
    setEnviando(false);
    if (error) setError("No se pudo enviar el enlace. Intenta de nuevo.");
    else setAviso("Te enviamos un enlace para restablecer tu contraseña.");
  }

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-2 md:grid-rows-1">
      {/* En celular la marca es una franja compacta para que el formulario quede a la vista; en computadora ocupa media pantalla. */}
      <section className="flex flex-col justify-between gap-2 bg-marca-fija px-6 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] pr-20 text-sobre-marca md:gap-0 md:p-10">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white p-1 md:size-16 md:rounded-2xl md:p-1.5">
            <Image src="/logo.png" alt="" width={48} height={58} priority className="h-full w-auto" />
          </span>
          <p className="text-xl font-extrabold">SAC Condomia</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-sobre-marca-suave md:text-5xl md:font-extrabold md:tracking-tight md:text-sobre-marca">Tu condominio, bajo control.</p>
          <p className="mt-4 hidden max-w-md text-sobre-marca-suave md:block">
            Visitas, paquetería, incidencias y cobranza en un solo lugar.
          </p>
        </div>
        <p className="hidden text-sm text-sobre-marca-suave md:block">Una solución de TGE Consulting</p>
      </section>

      <section className="flex items-start justify-center p-6 md:items-center">
        <form onSubmit={entrar} className="w-full max-w-sm space-y-5">
          <h1 className="text-3xl">Iniciar sesión</h1>

          <BotonHuella alEntrar={pasar} alFallar={falloHuella} />

          <label className="block">
            <span className="text-sm font-semibold">Correo</span>
            <input
              type="email"
              required
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "error-acceso" : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3"
            />
          </label>

          <div>
            <label htmlFor="contrasena" className="text-sm font-semibold">
              Contraseña
            </label>
            <div className="relative mt-1">
              <input
                id="contrasena"
                type={ver ? "text" : "password"}
                required
                autoComplete="current-password"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "error-acceso" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 w-full border-2 border-navy bg-surface pl-3 pr-12"
              />
              <button
                type="button"
                onClick={() => setVer((v) => !v)}
                aria-pressed={ver}
                aria-label="Mostrar contraseña"
                className="absolute inset-y-0 right-0 grid min-h-11 min-w-11 touch-manipulation place-items-center text-mute"
              >
                {ver ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            </div>
          </div>

          {error && (
            <div id="error-acceso" role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
              <p>{error}</p>
              {sinConfirmar && (
                <button type="button" onClick={reenviarConfirmacion} disabled={reenviando} className="mt-1 inline-flex min-h-11 items-center text-left underline disabled:opacity-60">
                  {reenviando ? "Enviando…" : "Reenviar el correo de confirmación"}
                </button>
              )}
            </div>
          )}
          {aviso && (
            <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
              {aviso}
            </p>
          )}

          <button
            disabled={cargando}
            className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
          >
            {cargando ? "Entrando…" : "Entrar"}
          </button>

          <div className="flex justify-between gap-4 text-sm">
            <button type="button" onClick={recuperar} disabled={enviando} className="inline-flex min-h-11 items-center text-left font-semibold underline disabled:opacity-60">
              {enviando ? "Enviando enlace…" : "¿Olvidaste tu contraseña?"}
            </button>
            <Link href="/" className="inline-flex min-h-11 items-center text-mute underline">
              Volver
            </Link>
          </div>
          <p className="text-sm">
            ¿Tienes un código de invitación?{" "}
            <Link href="/registro" className="inline-flex min-h-11 items-center font-semibold underline">
              Crea tu cuenta
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
