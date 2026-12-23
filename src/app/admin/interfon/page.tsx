import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, esReglaCasa, etiquetaLlamada, MOTIVOS, nombreReglaAjena, NOMBRE_LADO, TIPOS_REGLA, type Lado, type Llamada, type Motivo } from "@/lib/interfon";
import { celda, enlaceTactil, Etiqueta, Paginas, Tabla, Titulo } from "../ui";

export const metadata = { title: "Interfón de caseta · Administración" };

const POR_PAGINA = 50;

/** Bitácora de llamadas (quién respondió y cuándo) y mensajes por casa. La administración solo lee. */
export default async function BitacoraInterfon({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const pagina = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data, count }, hilosR, casasR] = await Promise.all([
    supabase
      .from("interfon_llamadas")
      .select(COLUMNAS_LLAMADA, { count: "exact" })
      .eq("condominio_id", condominioId)
      .order("creado_en", { ascending: false })
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    supabase.rpc("interfon_hilos", { p_condominio: condominioId }),
    supabase.rpc("interfon_reglas_de_casas", { p_condominio: condominioId }),
  ]);
  const casas = ((casasR.data ?? []) as { unidad: string; motivo: Motivo; regla: string; por: string | null; cuando: string }[]).filter((c) => esReglaCasa(c.regla));
  const hilos = ((hilosR.data ?? []) as { unidad: string; de: Lado; texto: string; creado_en: string }[]).sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const llamadas = (data ?? []) as unknown as Llamada[];
  const ids = llamadas.map((l) => l.id);
  // Los nombres los da una función que solo contesta a la administración; la tabla no los entrega a nadie.
  const [{ data: nombres }, { data: entradas }, { data: porRegla }] = await Promise.all([
    supabase.rpc("interfon_personas", { p_llamadas: ids }),
    supabase.from("visitas").select("interfon_llamada_id, visitante").in("interfon_llamada_id", ids),
    supabase.from("visitas").select("interfon_regla_id, visitante").in("interfon_regla_id", ids),
  ]);
  const personas = new Map(((nombres ?? []) as { id: string; llamo: string | null; respondio: string | null }[]).map((p) => [p.id, p]));
  const entrada = new Map([
    ...((entradas ?? []) as { interfon_llamada_id: string; visitante: string }[]).map((v) => [v.interfon_llamada_id, v.visitante] as const),
    ...((porRegla ?? []) as { interfon_regla_id: string; visitante: string }[]).map((v) => [v.interfon_regla_id, v.visitante] as const),
  ]);
  const ahora = ahoraMs();
  const total = count ?? 0;

  return (
    <>
      <Titulo>Interfón de caseta</Titulo>
      <h2 className="mb-1 text-xl">Si nadie contesta: reglas de las casas</h2>
      <p className="mb-3 max-w-xl text-sm text-mute">
        Cada casa elige qué hace la caseta con sus visitas, paquetes y proveedores cuando nadie contesta. La que no elige se queda en «No dejar pasar». Con «Recibirlo en caseta», el residente recibe ahí su paquete: el vigilante no lo recibe ni lo guarda. Con «Dejar pasar» y «Entregar en la puerta», la caseta toma identificación y placa, y registra la entrada por regla de la casa. A las casas de <Link href="/admin/cobranza/bloqueadas" className="underline">Unidades bloqueadas</Link> la caseta no les llama y sus reglas no aplican. Una llamada sin respuesta nunca queda como autorizada.
      </p>
      <Tabla columnas={["Casa", "Para", "Si nadie contesta", "La puso", "Desde"]} vacio={casasR.error ? "No se pudieron leer las reglas. Vuelve a cargar la página." : "Ninguna casa ha elegido su regla: en todas es «No dejar pasar»."}>
        {casas.map((c) => (
          <tr key={`${c.unidad}/${c.motivo}`}>
            <td className={`${celda} font-extrabold`}>{c.unidad}</td>
            <td className={celda}>{TIPOS_REGLA.find((t) => t.motivo === c.motivo)?.titulo ?? c.motivo}</td>
            <td className={celda}>{nombreReglaAjena(c.regla, c.motivo)}</td>
            <td className={celda}>{c.por ?? "Residente"}</td>
            <td className={celda}>{fechaHora(c.cuando)}</td>
          </tr>
        ))}
      </Tabla>
      <h2 className="mb-3 mt-8 text-xl">Llamadas</h2>
      <Tabla columnas={["Fecha", "Casa", "Quién llega", "Motivo", "Respuesta", "Respondió", "Entrada registrada", "Llamó"]} vacio="Aún no hay llamadas.">
        {llamadas.map((l) => {
          const e = etiquetaLlamada(l, ahora);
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
                {l.usada_en ? fechaHora(l.usada_en) : l.regla_usada_en ? fechaHora(l.regla_usada_en) : "—"}
                {l.regla_aplicada && <span className="block text-xs text-mute">Por regla de la casa: {nombreReglaAjena(l.regla_aplicada, l.motivo as Motivo).toLowerCase()}</span>}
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
