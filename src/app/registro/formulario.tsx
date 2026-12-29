"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const campo = "mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3";

/** `conPrueba`: ofrece la prueba gratis a quien administra. Dentro de la app para celular no se puede. */
export function FormularioRegistro({ codigoInicial, conPrueba }: { codigoInicial: string; conPrueba: boolean }) {
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState(codigoInicial);
  const [error, setError] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [ver, setVer] = useState(false);

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
      return;
    }
    setCargando(true);
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { nombre: nombre.trim(), codigo: codigo.trim() },
        emailRedirectTo: `${location.origin}/login`,
      },
    });
    setCargando(false);
    if (error) {
      setError(
        error.status === 429 || error.code === "over_email_send_rate_limit"
          ? "Se alcanzó el límite de correos de confirmación. Espera una hora e inténtalo de nuevo, o avisa a tu administrador."
          : error.code === "user_already_exists"
            ? "Ese correo ya tiene una cuenta. Inicia sesión y agrega este código en condomia.mx/invitacion."
            : error.code === "signup_disabled"
            ? "El registro de cuentas nuevas está desactivado en este momento. Avisa a tu administrador."
            : error.code === "weak_password"
            ? "La contraseña es muy débil: usa al menos 8 caracteres con letras y números."
            : "No se pudo crear la cuenta. Revisa tus datos o intenta con otro correo.",
      );
      return;
    }
    // Con un correo ya confirmado Supabase responde sin error, no manda nada y devuelve el usuario sin identidades.
    if (data.user && !data.session && data.user.identities?.length === 0) {
      setError("Ese correo ya tiene una cuenta confirmada, por eso no te enviamos otro correo. Inicia sesión con tu contraseña o recupérala desde ahí. Si tu código es nuevo, inicia sesión y agrégalo en condomia.mx/invitacion.");
      return;
    }
    if (data.session) {
      router.push("/seleccionar-condominio");
      router.refresh();
    } else {
      setConfirmar(true);
    }
  }

  if (confirmar)
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          <h1 className="text-3xl">Revisa tu correo</h1>
          <p role="status" className="border-2 border-navy bg-green-soft p-4 font-semibold">
            Te enviamos un enlace para confirmar tu cuenta. Después inicia sesión y verás tu condominio.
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
        <h1 className="text-3xl">Crear cuenta</h1>
        <label className="block text-sm font-semibold">
          Código de invitación
          <input
            required
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            maxLength={24}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className={`${campo} font-mono tracking-widest`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Nombre completo
          <input required value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Correo
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={campo} />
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
              aria-describedby={error ? "error-registro" : undefined}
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
        {error && (
          <p id="error-registro" role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
            {error}
          </p>
        )}
        <button
          disabled={cargando}
          className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
        >
          {cargando ? "Creando…" : "Crear cuenta"}
        </button>
        <p className="text-sm">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold underline">
            Inicia sesión
          </Link>
        </p>
        {conPrueba && (
          <p className="text-sm">
            ¿Administras un condominio y no tienes código?{" "}
            <Link href="/prueba" className="inline-flex min-h-11 items-center font-semibold underline">
              Pruébalo gratis
            </Link>
          </p>
        )}
        <p className="text-sm text-mute">
          Al crear tu cuenta aceptas los <Link href="/terminos" className="underline">términos y condiciones</Link> y el <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
        </p>
      </form>
    </main>
  );
}
