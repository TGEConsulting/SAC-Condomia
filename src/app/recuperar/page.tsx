"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { llaveDeAqui, olvidarLlave, quitarTodas } from "../huella/llave";

export default function Recuperar() {
  const router = useRouter();
  const [listo, setListo] = useState(false);
  const [password, setPassword] = useState("");
  const [ver, setVer] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [habiaHuella, setHabiaHuella] = useState(false);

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
  const [enviando, setEnviando] = useState(false);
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
    if (enviando) return;
    setError("");
    setEnviando(true);
    const { error } = await createClient().auth.resetPasswordForEmail(correo, { redirectTo: `${location.origin}/recuperar` });
    setEnviando(false);
    if (error) setError("No se pudo enviar el enlace. Intenta de nuevo en unos minutos.");
    else setEnviado(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando || guardado) return;
    setError("");
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
      return;
    }
    setGuardando(true);
    const { error } = await createClient().auth.updateUser({ password });
    setGuardando(false);
    if (error) {
      setError(error.code === "same_password" ? "La contraseña nueva debe ser distinta de la anterior." : "No se pudo actualizar la contraseña. Solicita un enlace nuevo.");
      return;
    }
    // Al cambiar la contraseña la base quita las huellas de todos los aparatos (huella_quitar_al_cambiar.sql).
    const habia = !!llaveDeAqui();
    setHabiaHuella(habia);
    olvidarLlave();
    void quitarTodas().catch(() => {});
    setGuardado(true);
    setTimeout(() => router.push("/seleccionar-condominio"), habia ? 3500 : 1200);
  }

  const alerta = error && (
    <p id="error-recuperar" role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
      {error}
    </p>
  );

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-5">
        <h1 className="text-3xl">{listo ? "Nueva contraseña" : "Recuperar contraseña"}</h1>
        {!listo ? (
          <div className="space-y-4">
            <p role="status" className="bg-amber-soft p-3 text-sm font-semibold text-amber">
              {motivo || "Abre esta página desde el enlace que enviamos a tu correo."} Abre el enlace en el mismo navegador y dispositivo desde donde lo pediste. Si no funciona, pide uno nuevo aquí.
            </p>
            {enviado ? (
              <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
                Te enviamos un enlace nuevo. Ábrelo en este mismo navegador.
              </p>
            ) : (
              <form onSubmit={reenviar} className="space-y-3">
                <label className="block">
                  <span className="text-sm font-semibold">Tu correo</span>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "error-recuperar" : undefined}
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3"
                  />
                </label>
                {alerta}
                <button disabled={enviando} aria-busy={enviando} className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija disabled:opacity-60">
                  {enviando ? "Enviando…" : "Enviarme un enlace nuevo"}
                </button>
              </form>
            )}
            <Link href="/login" className="flex min-h-11 items-center text-sm text-mute underline">
              Volver a iniciar sesión
            </Link>
          </div>
        ) : (
          <form onSubmit={guardar} className="space-y-5">
            <div>
              <label htmlFor="contrasena-nueva" className="text-sm font-semibold">
                Contraseña nueva (8 caracteres o más, con letras y números)
              </label>
              <div className="relative mt-1">
                <input
                  id="contrasena-nueva"
                  type={ver ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "error-recuperar" : undefined}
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
            {alerta}
            {guardado && (
              <p role="status" className="bg-green-soft p-3 text-sm font-semibold">
                Contraseña actualizada.{habiaHuella ? " Por seguridad, activa de nuevo tu huella en tu cuenta." : ""} Entrando…
              </p>
            )}
            <button
              disabled={guardando || guardado}
              aria-busy={guardando}
              className="min-h-11 w-full border-2 border-navy bg-green px-6 py-3 font-extrabold text-tinta-fija shadow-[6px_6px_0_var(--navy)] disabled:opacity-60"
            >
              {guardando ? "Guardando…" : "Guardar contraseña"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
