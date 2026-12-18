"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const campo = "mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3";

/** Deja solo los dígitos del teléfono: 10 (México) o hasta 13 con clave de país. */
function limpiarTelefono(texto: string) {
  return texto.replace(/\D/g, "");
}

export function FormularioPrueba({ dias }: { dias: number }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [condominio, setCondominio] = useState("");
  const [unidades, setUnidades] = useState("");
  const [password, setPassword] = useState("");
  const [trampa, setTrampa] = useState("");
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [ver, setVer] = useState(false);

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    // Campo trampa para bots: una persona nunca lo llena.
    if (trampa) {
      setEnviado(true);
      return;
    }
    const tel = limpiarTelefono(telefono);
    if (tel.length < 10 || tel.length > 13) {
      setError("Escribe tu teléfono a 10 dígitos (o con clave de país, hasta 13).");
      return;
    }
    if (condominio.trim().length < 2) {
      setError("Escribe el nombre de tu condominio.");
      return;
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
      return;
    }
    setCargando(true);
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        // El disparador alta_prueba_registrar guarda el alta; el condominio se crea al confirmar el correo.
        data: { nombre: nombre.trim(), telefono: tel, condominio: condominio.trim(), unidades: unidades.trim(), alta_prueba: "si" },
        emailRedirectTo: `${location.origin}/login`,
      },
    });
    setCargando(false);
    if (error) {
      setError(
        error.status === 429 || error.code === "over_email_send_rate_limit"
          ? "Se alcanzó el límite de correos de confirmación. Espera una hora e inténtalo de nuevo."
          : error.code === "user_already_exists"
            ? "Ese correo ya tiene una cuenta. Usa otro correo para la prueba o pide una demostración."
            : error.code === "signup_disabled"
              ? "El registro de cuentas nuevas está desactivado en este momento. Pide una demostración."
              : error.code === "weak_password"
                ? "La contraseña es muy débil: usa al menos 8 caracteres con letras y números."
                : "No se pudo crear la cuenta. Revisa tus datos o intenta con otro correo.",
      );
      return;
    }
    // Supabase no avisa si el correo ya existía (para no revelarlo): en ese caso la cuenta no trae identidades.
    if (data.user && data.user.identities?.length === 0) {
      setError("Ese correo ya tiene una cuenta. Usa otro correo para la prueba o pide una demostración.");
      return;
    }
    setEnviado(true);
  }

  if (enviado)
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          <h1 className="text-3xl">Revisa tu correo</h1>
          <p role="status" className="border-2 border-navy bg-green-soft p-4 font-semibold">
            Te enviamos un enlace para confirmar tu correo. Al confirmarlo creamos tu condominio de prueba por {dias} días; después inicia sesión
            y entrarás como administrador.
          </p>
          <Link href="/login" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-6 font-extrabold">
            Ir a iniciar sesión
          </Link>
        </div>
      </main>
    );

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form onSubmit={registrar} className="w-full max-w-sm space-y-5">
        <div>
          <h1 className="text-3xl">Prueba gratis {dias} días</h1>
          <p className="mt-2 text-sm text-mute">Sin tarjeta. Confirma tu correo y entra como administrador de tu condominio.</p>
        </div>
        <label className="block text-sm font-semibold">
          Nombre completo
          <input required value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} autoComplete="name" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Correo
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Teléfono (10 dígitos)
          <input type="tel" required value={telefono} onChange={(e) => setTelefono(e.target.value)} maxLength={20} autoComplete="tel" inputMode="tel" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Nombre del condominio
          <input required value={condominio} onChange={(e) => setCondominio(e.target.value)} maxLength={120} autoComplete="organization" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Número de viviendas (opcional)
          <input type="number" min={1} max={10000} value={unidades} onChange={(e) => setUnidades(e.target.value)} inputMode="numeric" className={campo} />
        </label>
        <div>
          <label htmlFor="contrasena" className="text-sm font-semibold">
            Contraseña (8 caracteres o más, con letras y números)
          </label>
          <div className="relative">
            <input
              id="contrasena"
              type={ver ? "text" : "password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "error-prueba" : undefined}
              className={`${campo} pr-12`}
            />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              aria-pressed={ver}
              aria-label="Mostrar contraseña"
              className="absolute bottom-0 right-0 grid min-h-11 min-w-11 touch-manipulation place-items-center text-mute"
            >
              {ver ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </div>
        </div>
        <label className="sr-only" aria-hidden>
          Sitio web
          <input tabIndex={-1} autoComplete="off" value={trampa} onChange={(e) => setTrampa(e.target.value)} />
        </label>
        {error && (
          <p id="error-prueba" role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
            {error}
          </p>
        )}
        <button
          disabled={cargando}
          className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
        >
          {cargando ? "Creando…" : "Empezar mi prueba"}
        </button>
        <p className="text-sm">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold underline">
            Inicia sesión
          </Link>
        </p>
        <p className="text-sm text-mute">
          Al crear tu cuenta aceptas los <Link href="/terminos" className="underline">términos y condiciones</Link> y el{" "}
          <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
        </p>
      </form>
    </main>
  );
}
