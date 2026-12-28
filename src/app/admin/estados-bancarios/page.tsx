import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { alternarExigirCorriente, contarPendientesFirma, eliminarEstadoBancario, enviarEstadoBancario, enviarRecordatorioFirma } from "../estados-bancarios-acciones";
import { Enlace as Link } from "@/app/enlace";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { SubirEstados } from "./subir";
import { Aviso, botonSecundario, celda, enlaceTactil, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Estados de cuenta del banco · Administración" };

export default async function EstadosBancarios({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; pagina?: string }> }) {
  const { ok, error, q: qCruda, pagina } = await searchParams;
  const q = (qCruda ?? "").trim().toLowerCase().slice(0, 60);
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: estados }, { data: situacion }, { data: reglas }, { data: aviso }] = await Promise.all([
    supabase.from("estados_bancarios").select("id, titulo, periodo, ruta, creado_en").eq("condominio_id", condominioId).order("periodo", { ascending: false }),
    supabase.rpc("situacion_aviso_unidades", { p_condominio: condominioId }),
    supabase.from("cobranza_reglas").select("estados_requieren_corriente").eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("avisos_condominio").select("titulo, archivo_url, creado_en").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle(),
  ]);
  const exige = reglas?.estados_requieren_corriente ?? true;
  type U = { unidad: string; propietario: string | null; firmantes: number; firmado_en: string | null; al_corriente: boolean };
  const unidades = (situacion ?? []) as U[];
  const firmadas = unidades.filter((u) => u.firmantes > 0).length;
  const reciben = unidades.filter((u) => u.firmantes > 0 && (!exige || u.al_corriente)).length;
  const encontradas = q ? unidades.filter((u) => `${u.unidad} ${u.propietario ?? ""}`.toLowerCase().includes(q)) : unidades;
  const p = paginar(encontradas, pagina, 50);
  const enlacePagina = (n: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (n > 1) sp.set("pagina", String(n));
    const cadena = sp.toString();
    return `/admin/estados-bancarios${cadena ? `?${cadena}` : ""}#firmas`;
  };

  const porAvisar = await contarPendientesFirma();
  const lista = estados ?? [];
  const pendientes = new Map<string, number>();
  const enlaces = new Map<string, string>();
  for (const e of lista) {
    const [{ data: d }, { data: u }] = await Promise.all([
      supabase.rpc("destinatarios_estado_bancario", { p_estado: e.id }),
      supabase.storage.from("estados_bancarios").createSignedUrl(e.ruta, 3600),
    ]);
    pendientes.set(e.id, new Set(((d ?? []) as { correo: string }[]).map((x) => x.correo.toLowerCase())).size);
    if (u?.signedUrl) enlaces.set(e.id, u.signedUrl);
  }

  return (
    <>
      <Titulo>Estados de cuenta del banco</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Cada mes sube el estado de cuenta del banco. Solo lo reciben por correo y lo consultan los residentes que firmaron el aviso de privacidad del condominio
        {exige ? " y están al corriente en sus cuotas" : ""}.
        {aviso?.archivo_url && (
          <>
            {" "}
            <a href={aviso.archivo_url} target="_blank" rel="noreferrer" className={`${enlaceTactil} font-semibold`}>
              Ver el aviso vigente (PDF)
            </a>
            .
          </>
        )}
      </p>

      <div className="mb-6 grid max-w-3xl gap-3 sm:grid-cols-3">
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-2xl font-extrabold">{firmadas} <span className="text-base font-semibold text-mute">de {unidades.length}</span></p>
          <p className="text-sm">unidades con aviso firmado</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-2xl font-extrabold">{reciben}</p>
          <p className="text-sm">unidades que reciben el estado de cuenta</p>
        </div>
        <form action={alternarExigirCorriente.bind(null, !exige)} className="border-2 border-navy bg-surface p-4">
          <p className="text-sm">
            Exigir estar al corriente: <strong>{exige ? "Sí" : "No"}</strong>
          </p>
          <BotonConfirmar
            className={`${botonSecundario} mt-2 w-full`}
            mensaje={exige ? "¿Dejar de exigir estar al corriente? Todas las unidades con aviso firmado recibirán el estado de cuenta del banco, aunque tengan adeudo." : "¿Exigir estar al corriente? Las unidades con adeudo vencido dejarán de recibir el estado de cuenta del banco."}
          >
            {exige ? "Dejar de exigirlo" : "Exigirlo"}
          </BotonConfirmar>
        </form>
      </div>

      <SubirEstados />

      <h2 className="mb-2 text-lg">Estados subidos</h2>
      <Tabla columnas={["Estado de cuenta", "Subido", "Pendientes de envío", ""]} vacio="Aún no has subido estados de cuenta.">
        {lista.map((e) => (
          <tr key={e.id}>
            <FilaCorta titulo={e.titulo} detalle={`Subido el ${fechaCorta(e.creado_en)}`} estado={(pendientes.get(e.id) ?? 0) > 0 ? <Etiqueta tono="ambar">{`${pendientes.get(e.id)} por enviar`}</Etiqueta> : <Etiqueta tono="verde">Enviado</Etiqueta>} />
            <td className={celda}>
              {enlaces.get(e.id) ? (
                <a href={enlaces.get(e.id)} target="_blank" rel="noreferrer" className={`${enlaceTactil} font-semibold`}>
                  {e.titulo}
                </a>
              ) : (
                e.titulo
              )}
            </td>
            <td className={celda}>{fechaCorta(e.creado_en)}</td>
            <td className={celda}>{pendientes.get(e.id) ?? 0} correos</td>
            <td className={celda}>
              <div className="flex flex-wrap items-center gap-2">
                {(pendientes.get(e.id) ?? 0) > 0 && (
                  <form action={enviarEstadoBancario.bind(null, e.id)} className="flex flex-wrap items-center gap-2">
                    <label className="flex min-h-11 items-center gap-2 text-xs font-semibold">
                      <input type="checkbox" name="confirmo" required className="size-5 accent-green" />
                      Confirmo el envío (hasta 25 por vez)
                    </label>
                    <BotonEnvio className={botonSecundario} pendiente="Enviando…">
                      Enviar
                    </BotonEnvio>
                  </form>
                )}
                <form action={eliminarEstadoBancario.bind(null, e.id)}>
                  <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold text-red" mensaje={`¿Eliminar «${e.titulo}»? Los residentes dejarán de verlo.`}>
                    Eliminar
                  </BotonConfirmar>
                </form>
              </div>
            </td>
          </tr>
        ))}
      </Tabla>

      <div className="mb-2 mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 id="firmas" className="scroll-mt-24 text-lg">Firma del aviso por unidad</h2>
        {firmadas > 0 && (
          <a href="/admin/estados-bancarios/firmas" target="_blank" className={botonSecundario}>
            Descargar avisos firmados (PDF)
          </a>
        )}
      </div>
      {porAvisar > 0 && (
        <form action={enviarRecordatorioFirma} className="mb-3 flex flex-wrap items-center gap-3 border-2 border-navy bg-surface p-3">
          <p className="text-sm">
            <strong>{porAvisar}</strong> correos de propietarios sin firma (no se repite a quien se avisó en los últimos 7 días).
          </p>
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="confirmo" required className="size-5 accent-green" />
            Confirmo el envío (hasta 25 por vez)
          </label>
          <BotonEnvio className={botonSecundario} pendiente="Enviando…">
            Enviar enlace para firmar
          </BotonEnvio>
        </form>
      )}
      <form action="/admin/estados-bancarios#firmas" className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar unidad o propietario…" aria-label="Buscar unidad o propietario" className="min-h-11 w-full max-w-sm border-2 border-navy bg-bg px-3" />
        <button className={botonSecundario}>Buscar</button>
      </form>
      {q && (
        <p role="status" className="mb-3 text-sm text-mute">
          {encontradas.length} resultados de «{q}».{" "}
          <Link href="/admin/estados-bancarios#firmas" className="inline-flex min-h-11 items-center font-semibold underline">
            Ver todas
          </Link>
        </p>
      )}
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de unidades (arriba)" className="mb-3" />
      <div id="tabla-firmas">
        <Tabla columnas={["Unidad", "Propietario", "Aviso", "Cuotas", "Recibe estado"]} vacio="Sin unidades.">
          {p.filas.map((u) => (
            <tr key={u.unidad}>
              <FilaCorta titulo={`Unidad ${u.unidad}`} detalle={u.propietario} estado={u.firmantes > 0 ? <Etiqueta tono="verde">Firmado</Etiqueta> : <Etiqueta tono="ambar">Sin firma</Etiqueta>} />
              <td className={celda}>{u.unidad}</td>
              <td className={celda}>{u.propietario ?? "—"}</td>
              <td className={celda}>{u.firmantes > 0 ? <Etiqueta tono="verde">firmado {u.firmado_en ? fechaCorta(u.firmado_en) : ""}</Etiqueta> : <Etiqueta tono="ambar">pendiente</Etiqueta>}
                {u.firmantes > 0 && (
                  <a href={`/admin/estados-bancarios/firmas?unidad=${encodeURIComponent(u.unidad)}`} target="_blank" className={`${enlaceTactil} ml-2 min-w-11 justify-center text-xs font-semibold`} aria-label={`PDF del aviso firmado, unidad ${u.unidad}`}>
                    PDF
                  </a>
                )}
              </td>
              <td className={celda}>{u.al_corriente ? <Etiqueta tono="verde">al corriente</Etiqueta> : <Etiqueta tono="rojo">con adeudo vencido</Etiqueta>}</td>
              <td className={celda}>{u.firmantes > 0 && (!exige || u.al_corriente) ? "Sí" : "No"}</td>
            </tr>
          ))}
        </Tabla>
      </div>
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de unidades" className="mt-4" />
    </>
  );
}
