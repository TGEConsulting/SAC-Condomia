import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, ESTADO_LLAMADA, estadoVisible, MOTIVOS, NOMBRE_LADO, REGLAS_SIN_RESPUESTA, type Lado, type Llamada } from "@/lib/interfon";
import { reglaSinRespuesta } from "@/app/interfon/datos";
import { BotonEnvio } from "../componentes";
import { guardarRegla } from "./acciones";
import { Aviso, botonPrimario, celda, enlaceTactil, Etiqueta, Paginas, Tabla, Titulo } from "../ui";

export const metadata = { title: "Interfón de caseta · Administración" };

const POR_PAGINA = 50;

/** Bitácora de llamadas (quién respondió y cuándo) y mensajes por casa. La administración solo lee. */
export default async function BitacoraInterfon({ searchParams }: { searchParams: Promise<{ pagina?: string; ok?: string; error?: string }> }) {
  const pagina = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  const { ok, error } = await searchParams;
  const [{ data, count }, hilosR, regla] = await Promise.all([
    supabase
      .from("interfon_llamadas")
      .select(COLUMNAS_LLAMADA, { count: "exact" })
      .eq("condominio_id", condominioId)
      .order("creado_en", { ascending: false })
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    supabase.rpc("interfon_hilos", { p_condominio: condominioId }),
    reglaSinRespuesta(supabase, condominioId),
  ]);
  const hilos = ((hilosR.data ?? []) as { unidad: string; de: Lado; texto: string; creado_en: string }[]).sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const llamadas = (data ?? []) as unknown as Llamada[];
  const ids = llamadas.map((l) => l.id);
  // Los nombres los da una función que solo contesta a la administración; la tabla no los entrega a nadie.
  const [{ data: nombres }, { data: entradas }] = await Promise.all([
    supabase.rpc("interfon_personas", { p_llamadas: ids }),
    supabase.from("visitas").select("interfon_llamada_id, visitante").in("interfon_llamada_id", ids),
  ]);
  const personas = new Map(((nombres ?? []) as { id: string; llamo: string | null; respondio: string | null }[]).map((p) => [p.id, p]));
  const entrada = new Map(((entradas ?? []) as { interfon_llamada_id: string; visitante: string }[]).map((v) => [v.interfon_llamada_id, v.visitante]));
  const ahora = ahoraMs();
  const total = count ?? 0;

  return (
    <>
      <Titulo>Interfón de caseta</Titulo>
      <Aviso ok={ok} error={error} />
      <section className="mb-8 max-w-xl border-2 border-navy bg-surface p-5">
        <form key={regla} action={guardarRegla} className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="text-xl font-extrabold">Si nadie contesta en la casa</legend>
            <p className="text-sm text-mute">Es la instrucción que ve la caseta. Una llamada sin respuesta nunca queda como autorizada.</p>
            {Object.entries(REGLAS_SIN_RESPUESTA).map(([clave, r]) => (
              <label key={clave} className="flex min-h-11 items-start gap-3 rounded-lg border border-mute p-3 text-sm has-[:checked]:bg-green-soft">
                <input type="radio" name="regla" value={clave} required defaultChecked={clave === regla} className="mt-0.5 size-4 shrink-0 accent-green" />
                <span>
                  <span className="block font-extrabold">{r.titulo}</span>
                  {r.detalle}
                </span>
              </label>
            ))}
          </fieldset>
          <BotonEnvio className={botonPrimario} pendiente="Guardando…">Guardar regla</BotonEnvio>
        </form>
      </section>
      <h2 className="mb-3 text-xl">Llamadas</h2>
      <Tabla columnas={["Fecha", "Casa", "Quién llega", "Motivo", "Respuesta", "Respondió", "Entrada registrada", "Llamó"]} vacio="Aún no hay llamadas.">
        {llamadas.map((l) => {
          const e = ESTADO_LLAMADA[estadoVisible(l, ahora)];
          return (
            <tr key={l.id}>
              <td className={celda}>{fechaHora(l.creado_en)}</td>
              <td className={`${celda} font-extrabold`}>{l.unidad}</td>
              <td className={celda}>{l.visitante}</td>
              <td className={celda}>{MOTIVOS[l.motivo] ?? l.motivo}</td>
              <td className={celda}>
                <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                {l.intentos > 1 && <span className="block text-xs text-mute">{l.intentos} intentos</span>}
              </td>
              <td className={celda}>{l.respondida_en ? `${personas.get(l.id)?.respondio ?? "Residente"} · ${fechaHora(l.respondida_en)}` : "—"}</td>
              <td className={celda}>
                {l.usada_en ? fechaHora(l.usada_en) : "—"}
                {entrada.has(l.id) && <span className="block text-xs text-mute">{entrada.get(l.id)}</span>}
              </td>
              <td className={celda}>{personas.get(l.id)?.llamo ?? "Vigilancia"}</td>
            </tr>
          );
        })}
      </Tabla>
      <Paginas
        p={{ pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), total, primera: total ? (pagina - 1) * POR_PAGINA + 1 : 0, ultima: Math.min(pagina * POR_PAGINA, total) }}
        enlace={(n) => `/admin/interfon${n > 1 ? `?pagina=${n}` : ""}`}
        etiqueta="Páginas de llamadas"
        className="mt-4"
      />
      <h2 className="mb-1 mt-8 text-xl">Mensajes</h2>
      <p className="mb-3 max-w-3xl text-sm text-mute">Lo que se escriben la caseta y cada casa. Aquí solo se leen, y los dos lados ven en su chat que la administración puede leerlos.</p>
      <Tabla columnas={["Casa", "Último mensaje", "Fecha"]} vacio="Aún no hay mensajes.">
        {hilos.map((h) => (
          <tr key={h.unidad}>
            <td className={celda}>
              <Link href={`/admin/interfon/mensajes/${encodeURIComponent(h.unidad)}`} className={`${enlaceTactil} font-extrabold`}>
                Casa {h.unidad}
              </Link>
            </td>
            <td className={celda}>
              <span className="line-clamp-2 [overflow-wrap:anywhere]">{NOMBRE_LADO[h.de]}: {h.texto}</span>
            </td>
            <td className={celda}>{fechaHora(h.creado_en)}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
