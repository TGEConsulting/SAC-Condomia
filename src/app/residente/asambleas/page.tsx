import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { videoActivo } from "@/lib/asamblea-video";
import { buttonVariants } from "@/components/tge";
import { Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { confirmarAsistencia, votarPunto } from "../asambleas-acciones";
import { Regreso } from "../regreso";
import { Aviso } from "@/app/admin/ui";
import { Renglones } from "@/app/renglon";

export const metadata = { title: "Asambleas · Residente" };

const ESTADO: Record<string, [string, string]> = { programada: ["Programada", "ambar"], en_curso: ["En curso", "verde"], cerrada: ["Cerrada", "gris"], cancelada: ["Cancelada", "rojo"] };

export default async function Asambleas({ searchParams }: { searchParams: Promise<{ id?: string; ok?: string; error?: string }> }) {
  const { id, ok, error } = await searchParams;
  const { supabase, user, condominioId, condominio, unidad } = await contextoRol(["residente"]);
  const { data: lista } = await supabase.from("asambleas").select("id, titulo, tipo, fecha, estado").eq("condominio_id", condominioId).neq("estado", "cancelada").order("fecha", { ascending: false }).limit(20);
  const actual = id ? (lista ?? []).find((a) => a.id === id) : undefined;

  if (!actual) {
    return (
      <>
      <Regreso href="/residente/comunidad">Comunidad</Regreso>
      <Tarjeta titulo="Asambleas" principal>
        {(lista ?? []).length === 0 ? (
          <p className="text-mute">Aún no hay asambleas convocadas.</p>
        ) : (
          <Renglones className="-mx-4 rounded-none border-x-0 sm:-mx-5">
            {(lista ?? []).map((a) => (
              <li key={a.id} className="border-b border-line last:border-b-0">
                <Link href={`/residente/asambleas?id=${a.id}`} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 active:bg-track focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-extrabold underline">{a.titulo}</span>
                    <span className="block text-sm text-mute">{fechaHora(a.fecha)}</span>
                  </span>
                  <Etiqueta tono={ESTADO[a.estado]?.[1] ?? "gris"}>{ESTADO[a.estado]?.[0] ?? a.estado}</Etiqueta>
                </Link>
              </li>
            ))}
          </Renglones>
        )}
      </Tarjeta>
      </>
    );
  }

  const [{ data: det }, { data: puntos }, { data: asist }, { data: perfil }] = await Promise.all([
    supabase.from("asambleas").select("*").eq("id", actual.id).single(),
    supabase.from("asamblea_puntos").select("id, orden, titulo, descripcion, votacion, abierta, cerrado, resultado").eq("asamblea_id", actual.id).order("orden"),
    supabase.from("asamblea_asistencia").select("unidad").eq("asamblea_id", actual.id).eq("unidad", unidad ?? ""),
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
  ]);
  const confirmada = (asist ?? []).length > 0;
  const ids = (puntos ?? []).map((p) => p.id);
  const { data: misVotos } = ids.length ? await supabase.from("asamblea_votos").select("punto_id, voto").in("punto_id", ids).eq("unidad", unidad ?? "") : { data: [] };
  const miVoto = new Map((misVotos ?? []).map((v) => [v.punto_id as string, v.voto as string]));
  const resultados = new Map<string, { favor: number; contra: number; abstencion: number }>();
  for (const p of (puntos ?? []).filter((x) => x.cerrado)) {
    const { data } = await supabase.rpc("resultados_punto", { p_punto: p.id });
    const r = (data as { favor: number; contra: number; abstencion: number }[] | null)?.[0];
    if (r) resultados.set(p.id, r);
  }
  let acta: string | null = null;
  if (det?.acta_documento) {
    const { data: d } = await supabase.from("documentos").select("ruta").eq("id", det.acta_documento).maybeSingle();
    if (d?.ruta) acta = (await supabase.storage.from("documentos").createSignedUrl(d.ruta, 3600)).data?.signedUrl ?? null;
  }
  const abierta = actual.estado === "en_curso" || actual.estado === "programada";
  const video = abierta && !!unidad && !!det?.video && videoActivo(condominio.modulos);

  return (
    <>
      <Regreso href="/residente/asambleas">Asambleas</Regreso>
      <Aviso ok={ok} error={error} />
      <Tarjeta titulo={actual.titulo} principal>
        <p className="text-sm text-mute">
          {fechaHora(actual.fecha)} · {actual.tipo}
          {det?.lugar ? ` · ${det.lugar}` : ""}
        </p>
        {det?.descripcion && <p className="mt-2 text-sm">{det.descripcion}</p>}
        <p className="mt-2 text-sm">Quórum requerido: {Number(det?.quorum_pct ?? 50)} % de las unidades. Cada unidad tiene un voto.</p>
        {video && (
          <div className="mt-3 space-y-2 rounded-lg border-2 border-navy p-3 text-sm">
            <p className="font-extrabold">{det?.video_abierta_en ? "La videoconferencia está abierta" : "Esta Asamblea tiene videoconferencia"}</p>
            {det?.video_abierta_en ? (
              <Link href={`/residente/asambleas/${actual.id}/sala`} className={`${buttonVariants({ size: "lg" })} w-full`}>
                Entrar y votar
              </Link>
            ) : (
              <p>Cuando la administración la abra, aquí aparece el botón para entrar. Vas a poder votar en la misma pantalla.</p>
            )}
            <p className="text-mute">Tu casa cuenta como presente cuando entra a la videoconferencia, vota o se registra en persona.</p>
          </div>
        )}
        <div className="mt-3">
          {confirmada ? (
            <Etiqueta tono="verde">Asistencia de tu unidad confirmada</Etiqueta>
          ) : abierta ? (
            <form action={confirmarAsistencia.bind(null, actual.id)} className="space-y-2 text-sm">
              <label className="block font-semibold">
                Quién asistirá por tu unidad
                <input name="asistente" defaultValue={perfil?.nombre ?? ""} maxLength={80} autoComplete="name" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
              </label>
              <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Confirmando…">
                Confirmar asistencia
              </BotonEnvio>
            </form>
          ) : (
            <p className="text-sm text-mute">Esta asamblea ya no recibe confirmaciones.</p>
          )}
        </div>
        {acta && (
          <a href={acta} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline">
            Ver el acta
          </a>
        )}
      </Tarjeta>

      {(puntos ?? []).map((p) => {
        const r = resultados.get(p.id);
        const mio = miVoto.get(p.id);
        return (
          <Tarjeta key={p.id} titulo={`${p.orden}. ${p.titulo}`}>
            {p.descripcion && <p className="text-sm">{p.descripcion}</p>}
            {p.votacion && p.cerrado && (
              <div className="mt-2 text-sm">
                <Etiqueta tono={p.resultado === "Aprobado" ? "verde" : p.resultado === "Rechazado" ? "rojo" : "gris"}>{p.resultado}</Etiqueta>
                {r && (
                  <p className="mt-1">
                    A favor {r.favor} · En contra {r.contra} · Abstención {r.abstencion}
                  </p>
                )}
                {mio && <p className="text-mute">Tu unidad votó: {mio === "favor" ? "a favor" : mio === "contra" ? "en contra" : "abstención"}.</p>}
              </div>
            )}
            {p.votacion && !p.cerrado && p.abierta && actual.estado === "en_curso" && (
              <div className="mt-3 space-y-2">
                {!confirmada && <p className="text-sm text-mute">Confirma primero la asistencia de tu unidad para votar.</p>}
                {mio && <p className="text-sm">Tu voto actual: <strong>{mio === "favor" ? "a favor" : mio === "contra" ? "en contra" : "abstención"}</strong></p>}
                {confirmada && (
                  <div className="grid grid-cols-3 gap-2">
                    {([["favor", "A favor"], ["contra", "En contra"], ["abstencion", "Abstención"]] as const).map(([k, v]) => (
                      <form key={k} action={votarPunto.bind(null, actual.id, p.id, k)}>
                        {/* Letra chica para que «Abstención» quepa en un tercio del ancho; el voto elegido lleva marca, no solo color. */}
                        <BotonEnvio className={`min-h-11 w-full rounded-lg border px-1 text-sm font-extrabold ${mio === k ? "border-tinta-fija bg-green text-tinta-fija outline-2 -outline-offset-2 outline-tinta-fija" : "border-mute bg-surface"}`} pendiente="…">
                          {mio === k ? `✓ ${v}` : v}
                        </BotonEnvio>
                      </form>
                    ))}
                  </div>
                )}
              </div>
            )}
            {p.votacion && !p.cerrado && !p.abierta && <p className="mt-2 text-sm text-mute">La votación de este punto aún no se abre.</p>}
          </Tarjeta>
        );
      })}
    </>
  );
}
