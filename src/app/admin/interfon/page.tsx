import { Enlace as Link } from "@/app/enlace";
import { devolucionesDe } from "@/app/interfon/datos";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, esReglaCasa, etiquetaLlamada, MOTIVOS, nombreDevolucion, nombreReglaAjena, NOMBRE_LADO, TIPOS_REGLA, type Lado, type Llamada, type Motivo } from "@/lib/interfon";
import { celda, enlaceTactil, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { conFiltros, finDia, FormFiltros, inicioDia, leerFiltros, mismaCasa, patronCasa, resolverNombres } from "./filtros";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Interfón de caseta · Administración" };

const POR_PAGINA = 50;
const HILOS_POR_PAGINA = 30;
const BASE = "/admin/interfon";

type Hilo = { unidad: string; de: Lado; texto: string; creado_en: string };

/** Bitácora de llamadas (quién respondió y cuándo) y mensajes por casa. La administración solo lee. */
export default async function BitacoraInterfon({ searchParams }: { searchParams: Promise<{ pagina?: string; pmsj?: string; casa?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const f = leerFiltros(sp);
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();

  let consulta = supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA, { count: "exact" }).eq("condominio_id", condominioId);
  if (f.casa) consulta = consulta.ilike("unidad", patronCasa(f.casa));
  if (f.desde) consulta = consulta.gte("creado_en", inicioDia(f.desde));
  if (f.hasta) consulta = consulta.lte("creado_en", finDia(f.hasta));
  // Con fechas, el último mensaje de cada casa dentro del rango; sin ellas, el resumen de siempre.
  let porFecha = supabase.from("interfon_mensajes").select("unidad, de, texto, creado_en").eq("condominio_id", condominioId);
  if (f.desde) porFecha = porFecha.gte("creado_en", inicioDia(f.desde));
  if (f.hasta) porFecha = porFecha.lte("creado_en", finDia(f.hasta));
  if (f.casa) porFecha = porFecha.ilike("unidad", patronCasa(f.casa));

  const [{ data, count }, hilosR, casasR, unidadesR] = await Promise.all([
    consulta.order("creado_en", { ascending: false }).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    f.desde || f.hasta ? porFecha.order("creado_en", { ascending: false }).limit(2000) : supabase.rpc("interfon_hilos", { p_condominio: condominioId }),
    supabase.rpc("interfon_reglas_de_casas", { p_condominio: condominioId }),
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("activa", true),
  ]);
  const todasReglas = ((casasR.data ?? []) as { unidad: string; motivo: Motivo; regla: string; por: string | null; cuando: string }[]).filter((c) => esReglaCasa(c.regla));
  const casas = f.casa ? todasReglas.filter((c) => mismaCasa(c.unidad, f.casa)) : todasReglas;
  // Casas activas sin ninguna regla elegida: ahí la caseta no deja pasar.
  const conRegla = new Set(todasReglas.map((c) => c.unidad));
  const sinRegla = unidadesR.error ? null : ((unidadesR.data ?? []) as { numero: string }[]).filter((u) => !conRegla.has(u.numero)).length;

  // Uno por casa (la consulta por fechas trae varios, el más reciente primero).
  const porCasa = new Map<string, Hilo>();
  for (const h of (hilosR.data ?? []) as Hilo[]) if ((!f.casa || mismaCasa(h.unidad, f.casa)) && !porCasa.has(h.unidad)) porCasa.set(h.unidad, h);
  const hilos = [...porCasa.values()].sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const pm = paginar(hilos, sp.pmsj, HILOS_POR_PAGINA);

  const llamadas = (data ?? []) as unknown as Llamada[];
  const ids = llamadas.map((l) => l.id);
  // Los nombres los da una función que solo contesta a la administración; la tabla no los entrega a nadie.
  const [{ data: nombres }, { data: entradas }, { data: porRegla }, devoluciones, { data: nombresDev }] = await Promise.all([
    supabase.rpc("interfon_personas", { p_llamadas: ids }),
    supabase.from("visitas").select("interfon_llamada_id, visitante").in("interfon_llamada_id", ids),
    supabase.from("visitas").select("interfon_regla_id, visitante").in("interfon_regla_id", ids),
    devolucionesDe(supabase, ids),
    supabase.rpc("interfon_devoluciones_personas", { p_llamadas: ids }),
  ]);
  const listaPersonas = (nombres ?? []) as { id: string; llamo: string | null; respondio: string | null }[];
  const personas = new Map(listaPersonas.map((p) => [p.id, p]));
  const listaDev = (nombresDev ?? []) as { id: string; llamo: string | null; contesto: string | null; nego: string | null }[];
  const personasDev = new Map(listaDev.map((p) => [p.id, p]));
  const nombre = await resolverNombres(supabase, condominioId, [...casas.map((c) => c.por), ...listaPersonas.flatMap((p) => [p.llamo, p.respondio]), ...listaDev.flatMap((p) => [p.llamo, p.contesto, p.nego])]);
  const entrada = new Map([
    ...((entradas ?? []) as { interfon_llamada_id: string; visitante: string }[]).map((v) => [v.interfon_llamada_id, v.visitante] as const),
    ...((porRegla ?? []) as { interfon_regla_id: string; visitante: string }[]).map((v) => [v.interfon_regla_id, v.visitante] as const),
  ]);
  const ahora = ahoraMs();
  const total = count ?? 0;
  const enlace = (extra: { pagina?: number; pmsj?: number }, ancla: string) => `${conFiltros(BASE, f, { pagina: extra.pagina ?? pagina, pmsj: extra.pmsj ?? pm.pagina })}#${ancla}`;

  return (
    <>
      <Titulo>Interfón de caseta</Titulo>
      <FormFiltros accion={BASE} f={f} />

      <h2 className="mb-1 text-xl">Si nadie contesta: reglas de las casas</h2>
      <p className="mb-3 max-w-xl text-sm text-mute">
        Cada casa elige qué hace la caseta con sus visitas, paquetes y proveedores cuando nadie contesta. La que no elige se queda en «No dejar pasar». Con «Recibirlo en caseta», el residente recibe ahí su paquete: el vigilante no lo recibe ni lo guarda. Con «Dejar pasar» y «Entregar en la puerta», la caseta toma identificación y placa, y registra la entrada por regla de la casa. A las casas de <Link href="/admin/cobranza/bloqueadas" className="underline">Unidades bloqueadas</Link> la caseta no les llama y sus reglas no aplican. Una llamada sin respuesta nunca queda como autorizada.
      </p>
      {!!sinRegla && (
        <p className="mb-3 text-sm font-semibold" role="status">
          {sinRegla === 1 ? "1 casa no ha elegido: la caseta no deja pasar." : `${sinRegla} casas no han elegido: la caseta no deja pasar.`}
        </p>
      )}
      <Tabla
        columnas={["Casa", "Para", "Si nadie contesta", "La puso", "Desde"]}
        vacio={casasR.error ? "No se pudieron leer las reglas. Vuelve a cargar la página." : f.casa ? `La casa ${f.casa} no ha elegido su regla: es «No dejar pasar».` : "Ninguna casa ha elegido su regla: en todas es «No dejar pasar»."}
      >
        {casas.map((c) => (
          <tr key={`${c.unidad}/${c.motivo}`}>
            <FilaCorta titulo={`Casa ${c.unidad} · ${TIPOS_REGLA.find((t) => t.motivo === c.motivo)?.titulo ?? c.motivo}`} detalle={nombreReglaAjena(c.regla, c.motivo)} />
            <td className={`${celda} font-extrabold`}>{c.unidad}</td>
            <td className={celda}>{TIPOS_REGLA.find((t) => t.motivo === c.motivo)?.titulo ?? c.motivo}</td>
            <td className={celda}>{nombreReglaAjena(c.regla, c.motivo)}</td>
            <td className={`${celda} [overflow-wrap:anywhere]`}>{nombre(c.por)}</td>
            <td className={`${celda} whitespace-nowrap`}>{fechaHora(c.cuando)}</td>
          </tr>
        ))}
      </Tabla>

      <h2 id="llamadas" className="mb-3 mt-8 scroll-mt-4 text-xl">
        Llamadas
      </h2>
      <Tabla columnas={["Fecha", "Casa", "Quién llega", "Resultado", "Respondió"]} vacio={f.casa || f.desde || f.hasta ? "No hay llamadas con estos filtros." : "Aún no hay llamadas."}>
        {llamadas.map((l) => {
          const e = etiquetaLlamada(l, ahora);
          const p = personas.get(l.id);
          const deCasa = devoluciones.filter((d) => d.llamada_id === l.id);
          const registrada = l.usada_en ?? l.regla_usada_en;
          return (
            <tr key={l.id}>
              <FilaCorta titulo={l.visitante} detalle={`Casa ${l.unidad} · ${fechaHora(l.creado_en)}`} estado={<Etiqueta tono={e.tono}>{e.texto}</Etiqueta>} />
              <td className={`${celda} whitespace-nowrap`}>{fechaHora(l.creado_en)}</td>
              <td className={`${celda} font-extrabold`}>{l.unidad}</td>
              <td className={celda}>
                <span className="[overflow-wrap:anywhere]">{l.visitante}</span>
                <span className="block text-xs text-mute">
                  {MOTIVOS[l.motivo] ?? l.motivo} · llamó {nombre(p?.llamo)}
                </span>
              </td>
              <td className={celda}>
                <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                {l.intentos > 1 && <span className="block text-xs text-mute">{l.intentos} intentos</span>}
                {l.no_antes_en && (
                  <span className="block text-xs text-mute">
                    Antes dijo que no {fechaHora(l.no_antes_en)} · {nombre(personasDev.get(deCasa[0]?.id)?.nego)}
                  </span>
                )}
                {deCasa.map((d) => (
                  <span key={d.id} className="block text-xs text-mute">
                    La casa llamó a la caseta {fechaHora(d.creado_en)} ({nombre(personasDev.get(d.id)?.llamo)}): {nombreDevolucion(d, ahora)}
                    {d.contestada_en && ` por ${nombre(personasDev.get(d.id)?.contesto)}`}
                  </span>
                ))}
                {registrada && (
                  <span className="block text-xs text-mute">
                    Entró {fechaHora(registrada)}
                    {entrada.has(l.id) && ` · ${entrada.get(l.id)}`}
                  </span>
                )}
                {l.regla_aplicada && <span className="block text-xs text-mute">Por regla de la casa: {nombreReglaAjena(l.regla_aplicada, l.motivo as Motivo).toLowerCase()}</span>}
              </td>
              <td className={celda}>
                {l.respondida_en ? (
                  <>
                    <span className="[overflow-wrap:anywhere]">{nombre(p?.respondio)}</span>
                    <span className="block text-xs text-mute">{fechaHora(l.respondida_en)}</span>
                  </>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          );
        })}
      </Tabla>
      <Paginas
        p={{ pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), total, primera: total ? (pagina - 1) * POR_PAGINA + 1 : 0, ultima: Math.min(pagina * POR_PAGINA, total) }}
        enlace={(n) => enlace({ pagina: n }, "llamadas")}
        etiqueta="Páginas de llamadas"
        className="mt-4"
      />

      <h2 id="mensajes" className="mb-1 mt-8 scroll-mt-4 text-xl">
        Mensajes
      </h2>
      <p className="mb-3 max-w-3xl text-sm text-mute">
        Lo que se escriben la caseta y cada casa. Aquí solo se leen, y los dos lados ven en su chat que la administración puede leerlos.
        {(f.desde || f.hasta) && " Con fechas, se muestra el último mensaje de cada casa dentro del rango."}
      </p>
      <Tabla columnas={["Casa", "Último mensaje", "Fecha"]} vacio={hilosR.error ? "No se pudieron leer los mensajes. Vuelve a cargar la página." : f.casa || f.desde || f.hasta ? "No hay mensajes con estos filtros." : "Aún no hay mensajes."}>
        {pm.filas.map((h) => (
          <tr key={h.unidad}>
            <FilaCorta titulo={`Casa ${h.unidad}`} detalle={`${NOMBRE_LADO[h.de]}: ${h.texto}`} />
            <td className={celda}>
              <Link href={conFiltros(`${BASE}/mensajes/${encodeURIComponent(h.unidad)}`, { casa: "", desde: f.desde, hasta: f.hasta })} className={`${enlaceTactil} font-extrabold`}>
                Casa {h.unidad}
              </Link>
            </td>
            <td className={celda}>
              <span className="line-clamp-2 [overflow-wrap:anywhere]">
                {NOMBRE_LADO[h.de]}: {h.texto}
              </span>
            </td>
            <td className={`${celda} whitespace-nowrap`}>{fechaHora(h.creado_en)}</td>
          </tr>
        ))}
      </Tabla>
      <Paginas p={pm} enlace={(n) => enlace({ pmsj: n }, "mensajes")} etiqueta="Páginas de mensajes" className="mt-4" />
    </>
  );
}
