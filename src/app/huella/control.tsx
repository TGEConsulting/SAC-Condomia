"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fechaCorta } from "@/lib/fechas";
import { recordarHuella } from "./acciones";
import { activarHuella, huellaDisponible, llaveDeAqui, olvidarLlave } from "./llave";

type Llave = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

/** Activa, enseña y quita la entrada con huella. `siNo`: lo que se ve si este aparato no puede; sin él, no se ve nada. */
export function ControlHuella({ correo, siNo = null }: { correo: string; siNo?: React.ReactNode }) {
  const [puede, setPuede] = useState<boolean | null>(null);
  const [llaves, setLlaves] = useState<Llave[]>([]);
  const [aqui, setAqui] = useState("");
  const [pide, setPide] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");

  async function leer() {
    const { data, error } = await createClient().auth.passkey.list();
    if (error) return false;
    setLlaves(data as Llave[]);
    setAqui(llaveDeAqui());
    return true;
  }

  useEffect(() => {
    void huellaDisponible().then(async (si) => setPuede(si && (await leer())));
  }, []);

  async function activar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setError("");
    setListo("");
    setOcupado(true);
    try {
      const r = await activarHuella(correo, contrasena);
      if ("texto" in r) return setError(r.texto);
      await recordarHuella(r.llave);
      await leer();
      setPide(false);
      setListo("Listo. La próxima vez que Condomia te pida entrar, toca «Entrar con huella».");
    } catch {
      setError("No se pudo activar tu huella. Inténtalo de nuevo.");
    } finally {
      setContrasena("");
      setOcupado(false);
    }
  }

  async function quitar(id: string) {
    if (ocupado) return;
    setError("");
    setListo("");
    setOcupado(true);
    const { error } = await createClient().auth.passkey.delete({ passkeyId: id });
    setOcupado(false);
    if (error) return setError("No se pudo quitar. Inténtalo de nuevo.");
    if (id === aqui) olvidarLlave();
    await leer();
    setListo("Quitada. Esa huella ya no abre tu cuenta; entra con tu contraseña.");
  }

  if (puede === null) return null;
  if (!puede) return siNo;
  const activa = llaves.some((l) => l.id === aqui);
  return (
    <div className="space-y-3 text-sm">
      <p className="font-semibold">{activa ? "La huella está activa en este aparato." : "Cuando se cierre tu sesión, entra con tu huella en lugar de escribir tu contraseña."}</p>
      {!activa && !pide && (
        <button type="button" onClick={() => { setPide(true); setListo(""); }} className="flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">
          <Fingerprint size={20} aria-hidden /> Activar en este aparato
        </button>
      )}
      {!activa && pide && (
        <form onSubmit={activar} className="space-y-3">
          <p>Actívala solo en tu celular. Si otra persona lo desbloquea con su huella, su rostro o el PIN, también podría entrar a tu cuenta.</p>
          <input type="email" name="correo" autoComplete="username" value={correo} readOnly hidden />
          <label className="block font-semibold">
            Tu contraseña de Condomia
            <input
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "error-huella" : undefined}
              className="mt-1 min-h-11 w-full border-2 border-navy bg-surface px-3 font-normal"
            />
          </label>
          <button disabled={ocupado} aria-busy={ocupado} className="min-h-11 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija disabled:opacity-60">
            {ocupado ? "Activando…" : "Continuar"}
          </button>
          <button type="button" onClick={() => { setPide(false); setContrasena(""); setError(""); }} disabled={ocupado} className="min-h-11 w-full touch-manipulation border-2 border-navy bg-surface font-extrabold disabled:opacity-60">
            Cancelar
          </button>
        </form>
      )}
      {error && <p id="error-huella" role="alert" className="bg-red-soft p-3 font-semibold text-red">{error}</p>}
      {listo && <p role="status" className="bg-green-soft p-3 font-semibold">{listo}</p>}
      {llaves.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {llaves.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold">{l.id === aqui ? "Este aparato" : "Otro aparato"}</span>
                <span className="block text-xs text-mute [overflow-wrap:anywhere]">
                  {l.friendly_name && l.friendly_name !== "Passkey" ? `${l.friendly_name} · ` : ""}Activada el {fechaCorta(l.created_at)}
                  {l.last_used_at ? ` · Usada el ${fechaCorta(l.last_used_at)}` : ""}
                </span>
              </span>
              <button type="button" onClick={() => quitar(l.id)} disabled={ocupado} aria-label={`Quitar la huella de ${l.id === aqui ? "este aparato" : "otro aparato"}`} className="min-h-11 shrink-0 touch-manipulation px-2 font-semibold underline disabled:opacity-60">
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-mute">
        Tu huella no sale de tu celular y Condomia no la recibe. Si cambias tu contraseña, hay que activarla de nuevo.{" "}
        <Link href="/privacidad" className="font-semibold underline">
          Aviso de privacidad
        </Link>
      </p>
    </div>
  );
}
