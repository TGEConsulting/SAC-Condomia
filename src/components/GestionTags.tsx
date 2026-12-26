"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmar } from "@/app/confirmar";
import { FilaCorta } from "@/app/renglon";
import { Etiqueta } from "@/app/admin/ui";

export interface UnidadOpcion {
  numero: string;
  propietario: string | null;
}
export interface ResidenteOpcion {
  user_id: string;
  nombre: string;
  unidad: string;
}
export interface TagFila {
  id: string;
  unidad: string;
  nombre_residente: string;
  card_no: string;
  tipo: "peatonal" | "vehicular";
  estado: "activo" | "suspendido" | "inactivo";
  sincronizado_hikvision: boolean;
  error_sincronizacion: string | null;
}
interface Props {
  unidades: UnidadOpcion[];
  residentes: ResidenteOpcion[];
  tags: TagFila[];
}
interface Respuesta {
  ok: boolean;
  mensaje?: string;
  error?: string;
}
type Aviso = { tipo: "ok" | "error"; texto: string } | null;

const campo = "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3";
const OTRO = "__otro__";

export function GestionTags({ unidades, residentes, tags }: Props) {
  const router = useRouter();
  const [unidad, setUnidad] = useState("");
  const [residente, setResidente] = useState("");
  const [nombreManual, setNombreManual] = useState("");
  const [cardNo, setCardNo] = useState("");
  const [tipo, setTipo] = useState<"peatonal" | "vehicular">("peatonal");
  const [cargando, setCargando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const avisoRef = useRef<HTMLParagraphElement>(null);

  // El aviso está arriba de la lista: tras actuar sobre un tag lejano se trae a la vista.
  useEffect(() => {
    if (aviso) avisoRef.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [aviso]);

  const delaUnidad = useMemo(() => residentes.filter((r) => r.unidad === unidad), [residentes, unidad]);
  const propietario = unidades.find((u) => u.numero === unidad)?.propietario ?? null;

  /** Llama a la API y traduce la respuesta a un aviso en español. */
  async function llamar(metodo: "POST" | "PATCH" | "DELETE", url: string, cuerpo: unknown): Promise<boolean> {
    try {
      const res = await fetch(url, { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      const datos = (await res.json().catch(() => ({}))) as Respuesta;
      const ok = res.ok && datos.ok;
      setAviso({ tipo: ok ? "ok" : "error", texto: (ok ? datos.mensaje : datos.error) ?? (ok ? "Listo." : "Ocurrió un error. Intenta de nuevo.") });
      router.refresh();
      return ok;
    } catch {
      setAviso({ tipo: "error", texto: "No hay conexión con el servidor. Revisa tu internet." });
      return false;
    }
  }

  async function handleAltaTag(e: React.FormEvent) {
    e.preventDefault();
    const res = delaUnidad.find((r) => r.user_id === residente);
    const nombre = res?.nombre ?? (residente === OTRO || !delaUnidad.length ? nombreManual.trim() : propietario ?? "");
    if (!unidad) return setAviso({ tipo: "error", texto: "Selecciona la unidad." });
    if (!nombre) return setAviso({ tipo: "error", texto: "Indica el nombre del residente." });
    if (!/^[A-Za-z0-9]{1,20}$/.test(cardNo.trim())) return setAviso({ tipo: "error", texto: "El número de tag debe tener de 1 a 20 letras o números." });
    setCargando(true);
    setAviso(null);
    const ok = await llamar("POST", "/api/tags", { unidad, nombre_residente: nombre, card_no: cardNo.trim(), tipo, user_id: res?.user_id ?? null });
    setCargando(false);
    if (ok) {
      setCardNo("");
      setNombreManual("");
      setResidente("");
    }
  }

  async function handleToggleEstado(t: TagFila) {
    setOcupado(t.id);
    setAviso(null);
    await llamar("PATCH", "/api/tags/estado", { id: t.id, estado: t.estado === "activo" ? "suspendido" : "activo" });
    setOcupado(null);
  }

  async function handleEliminarTag(t: TagFila) {
    if (!(await confirmar(`¿Eliminar el tag ${t.tipo} ${t.card_no} de la unidad ${t.unidad}? Dejará de abrir la puerta.`, { accion: "Eliminar" }))) return;
    setOcupado(t.id);
    setAviso(null);
    await llamar("DELETE", "/api/tags", { id: t.id });
    setOcupado(null);
  }

  return (
    <div className="space-y-6">
      {aviso && (
        <p ref={avisoRef} role={aviso.tipo === "error" ? "alert" : "status"} className={`scroll-mt-24 rounded-lg border-2 p-3 text-sm font-semibold ${aviso.tipo === "ok" ? "border-navy bg-green-soft" : "border-red bg-red-soft text-red"}`}>
          {aviso.texto}
        </p>
      )}

      <form onSubmit={handleAltaTag} className="grid gap-4 border-2 border-navy bg-surface p-5 sm:grid-cols-2">
        <h2 className="text-xl sm:col-span-2">Registrar tag de acceso</h2>
        <label className="block text-sm font-semibold">
          Unidad
          <select value={unidad} onChange={(e) => { setUnidad(e.target.value); setResidente(""); }} className={campo} required>
            <option value="">Selecciona…</option>
            {unidades.map((u) => (
              <option key={u.numero} value={u.numero}>
                {u.numero}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Residente
          {delaUnidad.length > 0 ? (
            <select value={residente} onChange={(e) => setResidente(e.target.value)} className={campo}>
              <option value="">{propietario ? `Propietario: ${propietario}` : "Selecciona…"}</option>
              {delaUnidad.map((r) => (
                <option key={r.user_id} value={r.user_id}>
                  {r.nombre}
                </option>
              ))}
              <option value={OTRO}>Otra persona…</option>
            </select>
          ) : (
            <input value={nombreManual} onChange={(e) => setNombreManual(e.target.value)} maxLength={32} placeholder={propietario ?? "Nombre completo"} className={campo} />
          )}
        </label>
        {residente === OTRO && (
          <label className="block text-sm font-semibold sm:col-span-2">
            Nombre de la persona
            <input value={nombreManual} onChange={(e) => setNombreManual(e.target.value)} maxLength={32} className={campo} />
          </label>
        )}
        <label className="block text-sm font-semibold">
          Tipo de tag
          <select value={tipo} onChange={(e) => setTipo(e.target.value as "peatonal" | "vehicular")} className={campo}>
            <option value="peatonal">Peatonal</option>
            <option value="vehicular">Vehicular</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Número de tag (cardNo)
          <input value={cardNo} onChange={(e) => setCardNo(e.target.value)} maxLength={20} inputMode="text" autoComplete="off" placeholder="Ej. 0012345678" className={campo} required />
        </label>
        <div className="flex items-end">
          <button disabled={cargando} className="min-h-11 w-full rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija disabled:opacity-60">
            {cargando ? "Registrando…" : "Registrar tag"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto border-2 border-navy bg-surface">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-navy">
              {["Unidad", "Residente", "Tipo", "Tag", "Estado", "Controlador", "Acciones"].map((h) => (
                <th key={h} scope="col" className="px-3 py-2 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tags.length ? (
              tags.map((t) => (
                <tr key={t.id} className="border-b border-line">
                  <FilaCorta titulo={`Unidad ${t.unidad}`} detalle={`${t.nombre_residente} · ${t.tipo === "vehicular" ? "vehicular" : "peatonal"}`} estado={<Etiqueta tono={t.estado === "activo" ? (t.sincronizado_hikvision ? "verde" : "ambar") : "rojo"}>{t.estado === "activo" ? (t.sincronizado_hikvision ? "Activo" : "Sin sincronizar") : "Suspendido"}</Etiqueta>} />
                  <td className="px-3 py-2 font-semibold">{t.unidad}</td>
                  <td className="px-3 py-2">{t.nombre_residente}</td>
                  <td className="px-3 py-2">{t.tipo === "vehicular" ? "Vehicular" : "Peatonal"}</td>
                  <td className="px-3 py-2 font-mono">{t.card_no}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${t.estado === "activo" ? "border-navy bg-green-soft" : "border-red bg-red-soft text-red"}`}>{t.estado === "activo" ? "Activo" : "Suspendido"}</span>
                  </td>
                  <td className="px-3 py-2">
                    <div>
                      {t.sincronizado_hikvision ? <span className="font-semibold">✓ Sincronizado</span> : <span className="font-semibold text-red">⚠ Pendiente</span>}
                      {!t.sincronizado_hikvision && t.error_sincronizacion && <span className="mt-1 block break-words text-xs text-red">{t.error_sincronizacion}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleToggleEstado(t)} disabled={ocupado === t.id} aria-busy={ocupado === t.id} className="min-h-11 rounded-lg border border-line px-3 font-semibold disabled:opacity-50">
                        {ocupado === t.id ? "Procesando…" : t.estado === "activo" ? "Suspender" : "Reactivar"}
                      </button>
                      <button type="button" onClick={() => handleEliminarTag(t)} disabled={ocupado === t.id} aria-label={`Eliminar el tag ${t.card_no} de la unidad ${t.unidad}`} className="min-h-11 rounded-lg border border-red px-3 font-semibold text-red disabled:opacity-50">
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-mute">
                  Aún no hay tags registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
