import { headers } from "next/headers";
import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { invitarUsuario } from "../acciones";
import { alternarComite, alternarPresidente, alternarSecretario, reactivarAcceso, revocarAcceso, revocarInvitacion } from "../usuarios-acciones";
import { BotonConfirmar, BotonCopiar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Usuarios · Administración" };

const ROLES: Record<string, string> = {
  administrador: "Administrador",
  vigilante: "Vigilante",
  residente: "Residente",
  comite: "Residente del comité",
  contador: "Contador (solo lectura)",
  proveedor: "Proveedor",
};

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; pagina?: string; pinv?: string }> }) {
  const { ok, error, q: qCruda, pagina, pinv } = await searchParams;
  const q = (qCruda ?? "").trim().toLowerCase().slice(0, 60);
  const { supabase, user, condominioId } = await contextoAdmin();
  const [{ data: ins }, { data: invs }] = await Promise.all([
    supabase.from("inscripciones").select("id, user_id, rol, unidad, estado, presidente, comite, secretario").eq("condominio_id", condominioId).order("creado_en"),
    supabase
      .from("invitaciones")
      .select("id, codigo, rol, unidad, expira_en, usada_por")
      .eq("condominio_id", condominioId)
      .order("creado_en", { ascending: false })
      .limit(150),
  ]);
  const ids = [...new Set(ins?.map((i) => i.user_id))];
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
  const { data: yo } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  const superadmin = !!yo?.es_superadmin;
  const nombres = new Map(perfiles?.map((p) => [p.id, p.nombre]));
  const hoy = hoyISO();
  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const encontrados = q ? (ins ?? []).filter((i) => `${nombres.get(i.user_id) ?? ""} ${i.unidad ?? ""} ${ROLES[i.rol] ?? ""} ${i.estado}`.toLowerCase().includes(q)) : (ins ?? []);
  const p = paginar(encontrados, pagina, 30);
  const pi = paginar(invs ?? [], pinv, 30);
  // Cada tabla tiene su propia página; el enlace conserva la búsqueda y la página de la otra.
  const enlace = (inscripciones: number, invitaciones: number, ancla: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (inscripciones > 1) sp.set("pagina", String(inscripciones));
    if (invitaciones > 1) sp.set("pinv", String(invitaciones));
    const cadena = sp.toString();
    return `/admin/usuarios${cadena ? `?${cadena}` : ""}#${ancla}`;
  };
  const enlaceIns = (n: number) => enlace(n, pi.pagina, "inscripciones");
  const enlaceInv = (n: number) => enlace(p.pagina, n, "invitaciones");

  return (
    <>
      <Titulo>Usuarios</Titulo>
      <Aviso ok={ok} error={error} />

      <form
        action={invitarUsuario}
        className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[1fr_1fr_auto] md:items-end"
      >
        <h2 className="text-xl md:col-span-3">Invitar usuario</h2>
        <p className="text-sm text-mute md:col-span-3">
          El comité entra como residente y además ve el reporte financiero (solo lectura). El Presidente es un administrador que también aprueba y paga los gastos; lo nombra el superadministrador. El Secretario solo autoriza el convenio de pago de la casa del Presidente; también lo nombra el superadministrador.
        </p>
        <label className="block">
          <span className="text-sm font-semibold">Rol</span>
          <select name="rol" defaultValue="residente" className={campo}>
            {Object.entries(ROLES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Unidad (opcional)</span>
          <input name="unidad" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Generando…">Generar código</BotonEnvio>
      </form>

      <h2 id="inscripciones" className="mb-3 scroll-mt-24 text-xl">Inscripciones</h2>
      <form action="/admin/usuarios" className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar por nombre, unidad o rol…" aria-label="Buscar usuario" className="min-h-11 w-full max-w-sm border-2 border-navy bg-bg px-3" />
        <button className={botonSecundario}>Buscar</button>
      </form>
      {q && (
        <p role="status" className="mb-3 text-sm text-mute">
          {encontrados.length} resultados de «{q}».{" "}
          <Link href="/admin/usuarios" className="inline-flex min-h-11 items-center font-semibold underline">
            Ver todos
          </Link>
        </p>
      )}
      <Paginas p={p} enlace={enlaceIns} etiqueta="Páginas de inscripciones (arriba)" className="mb-3" />
      <Tabla columnas={["Usuario", "Rol", "Unidad", "Estado", ""]} vacio="Sin usuarios.">
        {p.filas.map((i) => (
          <tr key={i.id}>
            <FilaCorta titulo={nombres.get(i.user_id) ?? "Sin nombre"} detalle={[i.presidente ? "Presidente" : i.rol === "comite" ? "Residente" : ROLES[i.rol], i.unidad ? `unidad ${i.unidad}` : null, i.comite || i.rol === "comite" ? "comité" : null, i.secretario ? "Secretario" : null].filter(Boolean).join(" · ")} estado={<Etiqueta tono={i.estado === "activo" ? "verde" : i.estado === "invitado" ? "ambar" : "rojo"}>{i.estado}</Etiqueta>} />
            <td className={`${celda} font-semibold`}>{nombres.get(i.user_id) ?? "—"}</td>
            <td className={celda}>
              {i.presidente ? "Presidente" : i.rol === "comite" ? "Residente" : ROLES[i.rol]}
              {(i.comite || i.rol === "comite") && <span className="block text-xs font-semibold text-mute">Comité</span>}
              {i.secretario && <span className="block text-xs font-semibold text-mute">Secretario</span>}
            </td>
            <td className={celda}>{i.unidad ?? "—"}</td>
            <td className={celda}>
              <Etiqueta tono={i.estado === "activo" ? "verde" : i.estado === "invitado" ? "ambar" : "rojo"}>
                {i.estado}
              </Etiqueta>
            </td>
            <td className={celda}>
              <div className="flex flex-wrap justify-end gap-2">
              {i.estado === "activo" && i.rol === "residente" && (
                <form action={alternarComite.bind(null, i.id, !i.comite)}>
                  <BotonConfirmar className={botonSecundario} mensaje={i.comite ? `¿Quitar del comité a ${nombres.get(i.user_id) ?? "este residente"}?` : `¿Hacer comité a ${nombres.get(i.user_id) ?? "este residente"}? Podrá ver el reporte financiero.`}>{i.comite ? "Quitar del comité" : "Hacer comité"}</BotonConfirmar>
                </form>
              )}
              {superadmin && i.estado === "activo" && i.rol === "residente" && (
                <form action={alternarSecretario.bind(null, i.id, !i.secretario)}>
                  <BotonConfirmar className={botonSecundario} mensaje={i.secretario ? `¿Quitar como Secretario a ${nombres.get(i.user_id) ?? "este residente"}?` : `¿Nombrar Secretario a ${nombres.get(i.user_id) ?? "este residente"}? Podrá autorizar el convenio de pago de la casa del Presidente.`}>{i.secretario ? "Quitar Secretario" : "Nombrar Secretario"}</BotonConfirmar>
                </form>
              )}
              {superadmin && i.estado === "activo" && i.rol === "administrador" && (
                <form action={alternarPresidente.bind(null, i.id, !i.presidente)}>
                  <BotonConfirmar className={botonSecundario} mensaje={i.presidente ? `¿Quitar como Presidente a ${nombres.get(i.user_id) ?? "este administrador"}?` : `¿Nombrar Presidente a ${nombres.get(i.user_id) ?? "este administrador"}? Podrá aprobar y pagar gastos.`}>{i.presidente ? "Quitar Presidente" : "Nombrar Presidente"}</BotonConfirmar>
                </form>
              )}
              {i.user_id === user.id ? (
                <span className="self-center text-sm text-mute">Es tu cuenta</span>
              ) : i.estado === "revocado" ? (
                <form action={reactivarAcceso.bind(null, i.id)}>
                  <BotonEnvio className={botonSecundario}>Reactivar</BotonEnvio>
                </form>
              ) : (
                <form action={revocarAcceso.bind(null, i.id)}>
                  <BotonConfirmar className={`${botonSecundario} text-red`} mensaje={`¿Revocar el acceso de ${nombres.get(i.user_id) ?? "este usuario"}? Dejará de poder entrar a este condominio.`}>
                    Revocar acceso
                  </BotonConfirmar>
                </form>
              )}
              </div>
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas p={p} enlace={enlaceIns} etiqueta="Páginas de inscripciones" className="mt-4" />

      <h2 id="invitaciones" className="mb-3 mt-8 scroll-mt-24 text-xl">Invitaciones</h2>
      <Paginas p={pi} enlace={enlaceInv} etiqueta="Páginas de invitaciones (arriba)" className="mb-3" />
      <Tabla columnas={["Código", "Enlace de registro", "Rol", "Unidad", "Estado", ""]} vacio="Sin invitaciones.">
        {pi.filas.map((i) => (
          <tr key={i.id}>
            <FilaCorta titulo={<span className="font-mono tracking-widest">{i.codigo}</span>} detalle={`${ROLES[i.rol]}${i.unidad ? ` · unidad ${i.unidad}` : ""}`} estado={i.usada_por ? <Etiqueta tono="verde">Usada</Etiqueta> : i.expira_en.slice(0, 10) < hoy ? <Etiqueta tono="gris">Vencida</Etiqueta> : <Etiqueta tono="ambar">Vigente</Etiqueta>} />
            <td className={`${celda} font-mono font-extrabold tracking-widest`}>{i.codigo}</td>
            <td className={`${celda} break-all text-xs`}>
              <div className="min-w-0">
              {`${origen}/registro?codigo=${i.codigo}`}
              {!i.usada_por && i.expira_en.slice(0, 10) >= hoy && (
                <BotonCopiar texto={`${origen}/registro?codigo=${i.codigo}`} titulo="Invitación a SAC Condomia" className={`${botonSecundario} mt-1 block`}>
                  Copiar o compartir
                </BotonCopiar>
              )}
              </div>
            </td>
            <td className={celda}>{ROLES[i.rol]}</td>
            <td className={celda}>{i.unidad ?? "—"}</td>
            <td className={celda}>
              {i.usada_por ? (
                <Etiqueta tono="verde">Usada</Etiqueta>
              ) : i.expira_en.slice(0, 10) < hoy ? (
                <Etiqueta tono="gris">Vencida</Etiqueta>
              ) : (
                <Etiqueta tono="ambar">Vigente hasta {fechaCorta(i.expira_en)}</Etiqueta>
              )}
            </td>
            <td className={celda}>
              {!i.usada_por && (
                <form action={revocarInvitacion.bind(null, i.id)}>
                  <BotonConfirmar className={`${botonSecundario} text-red`} mensaje={`¿Cancelar la invitación ${i.codigo}? El código dejará de servir.`}>
                    Cancelar
                  </BotonConfirmar>
                </form>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas p={pi} enlace={enlaceInv} etiqueta="Páginas de invitaciones" className="mt-4" />
    </>
  );
}
