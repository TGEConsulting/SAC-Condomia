import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { urlsFirmadas } from "@/lib/fotos";
import { faltantesFiscales, permitidoAhora, resumenHorario } from "@/lib/proveedores";
import { CamposProveedor } from "../../proveedores-campos";
import { actualizarProveedor, asignarQrProveedor, cambiarEstadoProveedor, crearProveedor, eliminarProveedor, importarProveedores, quitarQrProveedor } from "../proveedores-acciones";
import { QR } from "../qr";
import { CamposFiscales, type Fiscales } from "./campos-fiscales";
import { BotonConfirmar, BotonEnvio, BuscadorTabla } from "../componentes";
import { Aviso, botonPrimario, Etiqueta, Titulo } from "../ui";

export const metadata = { title: "Proveedores · Administración" };

const ESTADO: Record<string, [string, string]> = { pendiente: ["Por aprobar", "ambar"], autorizado: ["Autorizado", "verde"], suspendido: ["Suspendido", "rojo"] };

export default async function Proveedores({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data } = await supabase.from("proveedores_autorizados").select("*").eq("condominio_id", condominioId).order("nombre");
  const lista = [...(data ?? [])].sort((a, b) => (a.estado === "pendiente" ? -1 : 0) - (b.estado === "pendiente" ? -1 : 0));
  const pendientes = lista.filter((p) => p.estado === "pendiente").length;
  const { data: fiscalesData } = await supabase.from("proveedores_fiscales").select("*").eq("condominio_id", condominioId);
  const fiscales = new Map(((fiscalesData ?? []) as (Fiscales & { proveedor_id: string })[]).map((f) => [f.proveedor_id, f]));
  const documentos = await urlsFirmadas(supabase, [...fiscales.values()].flatMap((f) => [f.constancia_fiscal, f.opinion_cumplimiento, f.caratula_bancaria]));
  // Usuarios de la app con rol de proveedor: a ellos se les puede asignar el QR para que lo vean en su Inicio.
  const { data: cuentas } = await supabase.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "proveedor").eq("estado", "activo");
  const idsCuentas = [...new Set((cuentas ?? []).map((c) => c.user_id))];
  const { data: perfiles } = idsCuentas.length ? await supabase.from("perfiles").select("id, nombre").in("id", idsCuentas) : { data: [] as { id: string; nombre: string | null }[] };
  const usuarios = idsCuentas.map((id) => ({ id, nombre: perfiles?.find((x) => x.id === id)?.nombre || "Proveedor sin nombre" }));

  return (
    <>
      {moduloActivo(condominio.modulos, "gastos") && (
        <Link href="/admin/gastos" className="inline-flex min-h-11 items-center text-sm underline">
          ← Gastos
        </Link>
      )}
      <Titulo>Proveedores</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Catálogo de proveedores que pueden entrar al condominio, con sus días, horario y unidades. El vigilante lo consulta en la caseta y registra la entrada con un toque; si llega alguien nuevo, el vigilante lo da de alta y queda <strong>por aprobar</strong> hasta que tú lo autorices.
      </p>
      <p className="mb-4 max-w-3xl text-sm text-mute">Los técnicos de compañías de servicios que van a una casa (Telmex, CFE, gas, agua, internet…) no se dan de alta aquí: la caseta los registra en Entregas / Servicios.</p>
      {pendientes > 0 && <p className="mb-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">{pendientes} proveedor(es) dados de alta por vigilancia esperan tu aprobación.</p>}

      <details className="mb-6 border-2 border-navy bg-surface" open={lista.length === 0}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold"><span>Dar de alta un proveedor</span></summary>
        <form action={crearProveedor} className="space-y-3 border-t border-line p-4">
          <CamposProveedor />
          <CamposFiscales condominioId={condominioId} />
          <BotonEnvio className={botonPrimario} pendiente="Guardando…">
            Autorizar proveedor
          </BotonEnvio>
        </form>
      </details>

      <details className="mb-6 border-2 border-navy bg-surface" open={!!error && /fila|archivo|Excel|importa/i.test(error)}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold"><span>Importar proveedores desde Excel</span></summary>
        <form action={importarProveedores} className="space-y-3 border-t border-line p-4">
          <p className="text-sm text-mute">
            Descarga la plantilla, llena una fila por proveedor y súbela aquí. Los nuevos se dan de alta autorizados; los que ya están se completan sin borrar lo que tenían. Si una fila trae pago programado, el proveedor se agrega al programa de gastos.
          </p>
          <a href="/admin/proveedores/plantilla" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Descargar plantilla (.xlsx)
          </a>
          <input type="file" name="archivo" accept=".xlsx" required aria-label="Archivo de proveedores (.xlsx)" className="block min-h-11 w-full border-2 border-navy bg-bg p-2 text-sm" />
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="solo_validar" defaultChecked className="size-5 accent-green" />
            Solo validar (no guardar nada)
          </label>
          <BotonEnvio className={botonPrimario} pendiente="Procesando archivo…">Revisar o importar</BotonEnvio>
        </form>
      </details>

      <BuscadorTabla tabla="lista-proveedores" placeholder="Buscar por nombre, empresa o servicio…" />
      <ul id="lista-proveedores" className="space-y-3">
        {lista.length === 0 && <li className="border-2 border-navy bg-surface p-6 text-center text-mute">Aún no hay proveedores. Da de alta al primero.</li>}
        {lista.map((p) => {
          const [etiqueta, tono] = ESTADO[p.estado];
          const f = fiscales.get(p.id);
          const faltan = faltantesFiscales(f);
          return (
            <li key={p.id} data-fila className="border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-extrabold">
                    {p.nombre} <span className="font-semibold text-mute">{p.empresa ? `· ${p.empresa}` : ""}</span>
                  </p>
                  <p className="text-sm text-mute">
                    {p.servicio ?? "Sin servicio indicado"} · {resumenHorario(p)}
                    {p.unidades.length ? ` · unidades ${p.unidades.join(", ")}` : " · áreas comunes o todas"}
                  </p>
                  {(p.telefono || p.identificacion) && (
                    <p className="text-sm text-mute">
                      {p.telefono ? `Tel. ${p.telefono}` : ""}
                      {p.telefono && p.identificacion ? " · " : ""}
                      {p.identificacion ? `ID ${p.identificacion}` : ""}
                    </p>
                  )}
                  {p.notas && <p className="mt-1 text-sm">«{p.notas}»</p>}
                  {f && (f.rfc || f.clabe) && (
                    <p className="mt-1 text-sm">
                      {[f.razon_social, f.rfc ? `RFC ${f.rfc}` : null, f.banco, f.clabe ? `CLABE ${f.clabe}` : null].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {faltan.length > 0 && <p className="mt-1 text-sm font-semibold text-amber">Falta: {faltan.join(", ")}.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Etiqueta tono={tono}>{etiqueta}</Etiqueta>
                  {p.estado === "autorizado" && <Etiqueta tono={permitidoAhora(p) ? "verde" : "gris"}>{permitidoAhora(p) ? "Puede entrar ahora" : "Fuera de horario"}</Etiqueta>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {p.estado !== "autorizado" && (
                  <form action={cambiarEstadoProveedor.bind(null, p.id, "autorizado")}>
                    <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija" pendiente="…">
                      {p.estado === "pendiente" ? "Aprobar" : "Reactivar"}
                    </BotonEnvio>
                  </form>
                )}
                {p.estado === "autorizado" && (
                  <form action={cambiarEstadoProveedor.bind(null, p.id, "suspendido")}>
                    <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold" mensaje={`¿Suspender a ${p.nombre}? Ya no podrá entrar.`}>
                      Suspender
                    </BotonConfirmar>
                  </form>
                )}
                <form action={eliminarProveedor.bind(null, p.id)}>
                  <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold text-red" mensaje={`¿Eliminar a ${p.nombre} del catálogo?`}>
                    Eliminar
                  </BotonConfirmar>
                </form>
              </div>
              {p.estado === "autorizado" && (
                <details className="mt-2" open={!!p.codigo_qr}>
                  <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold"><span>QR de acceso{p.codigo_qr ? "" : " (sin asignar)"}</span></summary>
                  <div className="flex flex-wrap items-start gap-4 pt-2">
                    {p.codigo_qr && (
                      <div className="flex flex-col items-center gap-1 rounded-lg border border-line bg-white p-3 text-tinta-fija">
                        <QR valor={p.codigo_qr} tamano={132} />
                        <p className="font-mono text-sm font-extrabold tracking-widest">{p.codigo_qr}</p>
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-sm text-mute">
                        {p.codigo_qr
                          ? p.user_id
                            ? `Asignado a ${usuarios.find((u) => u.id === p.user_id)?.nombre ?? "un usuario"}: lo ve en su Inicio. La caseta lo lee para registrar entrada y salida.`
                            : "Sin usuario de la app: imprime o comparte este QR con el proveedor. La caseta lo lee para registrar entrada y salida."
                          : "Con el QR la caseta registra la entrada y la salida del proveedor con solo leerlo."}
                      </p>
                      <form action={asignarQrProveedor.bind(null, p.id)} className="flex flex-wrap items-end gap-2">
                        <label className="block text-sm font-semibold">
                          Usuario de la app
                          <select name="user_id" defaultValue={p.user_id ?? ""} className="mt-1 block min-h-11 w-full min-w-48 rounded-lg border border-line bg-bg px-3 font-normal">
                            <option value="">Sin usuario (QR impreso)</option>
                            {usuarios.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nombre}
                              </option>
                            ))}
                          </select>
                        </label>
                        {p.codigo_qr ? (
                          <BotonConfirmar className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija" mensaje="¿Generar un QR nuevo? El anterior dejará de servir.">
                            Guardar y renovar QR
                          </BotonConfirmar>
                        ) : (
                          <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija" pendiente="Asignando…">
                            Asignar QR
                          </BotonEnvio>
                        )}
                      </form>
                      {p.codigo_qr && (
                        <form action={quitarQrProveedor.bind(null, p.id)}>
                          <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold text-red" mensaje={`¿Quitar el QR de ${p.nombre}? Ya no podrá usarlo en la caseta.`}>
                            Quitar QR
                          </BotonConfirmar>
                        </form>
                      )}
                    </div>
                  </div>
                </details>
              )}
              <details className="mt-2">
                <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold"><span>Editar</span></summary>
                <form action={actualizarProveedor.bind(null, p.id)} className="space-y-3 pt-2">
                  <CamposProveedor v={p} />
                  <CamposFiscales condominioId={condominioId} v={f} urls={documentos} />
                  <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija" pendiente="Guardando…">
                    Guardar cambios
                  </BotonEnvio>
                </form>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
