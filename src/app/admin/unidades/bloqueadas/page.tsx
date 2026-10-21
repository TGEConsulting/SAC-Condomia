import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { BuscadorTabla } from "../../componentes";
import { celda, Etiqueta, Tabla, Titulo } from "../../ui";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

type Fila = { unidad: string; propietario: string | null; meses_adeudo: number; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null };

export default async function UnidadesBloqueadas({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const todasConProximas = ((data ?? []) as Fila[]).map((f) => ({ ...f, saldo_morosidad: Number(f.saldo_morosidad), saldo_fondo: Number(f.saldo_fondo) }));
  const todas = todasConProximas;
  const filtro = motivo === "morosidad" || motivo === "fondo" || motivo === "proximas" ? motivo : "todas";
  const filas = todas.filter((f) => (filtro === "morosidad" ? f.por_morosidad : filtro === "fondo" ? f.por_fondo : filtro === "proximas" ? !!f.fondo_desde && !f.por_fondo : f.por_morosidad || f.por_fondo));
  const nMor = todas.filter((f) => f.por_morosidad).length;
  const nFon = todas.filter((f) => f.por_fondo).length;
  const nProx = todas.filter((f) => f.fondo_desde && !f.por_fondo).length;
  const chip = (clave: string, texto: string) => (
    <Link
      href={clave === "todas" ? "/admin/unidades/bloqueadas" : `/admin/unidades/bloqueadas?motivo=${clave}`}
      className={`flex min-h-11 items-center border-2 border-navy px-4 text-sm font-extrabold ${filtro === clave ? "bg-green text-[#132c4b]" : "bg-surface"}`}
    >
      {texto}
    </Link>
  );

  return (
    <>
      <Link href="/admin/unidades" className="text-sm underline">
        ← Unidades
      </Link>
      <Titulo>Unidades bloqueadas: reservaciones y pases</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Se calcula sola con las cuotas de hoy. <strong>Por morosidad:</strong> mantenimiento vencido de meses anteriores (el mes en curso no cuenta).{" "}
        <strong>Por fondo de reserva</strong> ($2,000 en dos mitades de $1,000): quien deba más de $1,000 se bloquea el 1 de noviembre de 2026; quien solo deba la segunda mitad, el 1 de enero de 2027. Bloquear significa que no pueden hacer reservaciones ni generar pases de visita. Al pagar, la unidad sale de la lista.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        {chip("todas", `Bloqueadas hoy (${todas.filter((f) => f.por_morosidad || f.por_fondo).length})`)}
        {chip("morosidad", `Por morosidad (${nMor})`)}
        {chip("fondo", `Por fondo de reserva (${nFon})`)}
        {chip("proximas", `Fondo: se bloquean pronto (${nProx})`)}
      </div>
      <BuscadorTabla tabla="tabla-bloqueadas" placeholder="Buscar unidad o propietario…" />
      <div id="tabla-bloqueadas">
        <Tabla columnas={["Unidad", "Propietario", "Motivo", "Meses de adeudo", "Saldo morosidad", "Saldo fondo de reserva", ""]} vacio="Ninguna unidad bloqueada.">
          {filas.map((f) => (
            <tr key={f.unidad}>
              <td className={`${celda} font-extrabold`}>{f.unidad}</td>
              <td className={celda}>{f.propietario ?? "—"}</td>
              <td className={celda}>
                <div className="flex flex-wrap gap-1">
                  {f.por_morosidad && <Etiqueta tono="rojo">morosidad</Etiqueta>}
                  {f.por_fondo && <Etiqueta tono="ambar">fondo de reserva</Etiqueta>}
                  {f.fondo_desde && !f.por_fondo && <Etiqueta tono="gris">fondo desde {new Date(`${f.fondo_desde}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</Etiqueta>}
                </div>
              </td>
              <td className={celda}>{f.por_morosidad ? f.meses_adeudo : "—"}</td>
              <td className={celda}>{f.por_morosidad ? MXN.format(f.saldo_morosidad) : "—"}</td>
              <td className={celda}>{f.fondo_desde ? MXN.format(f.saldo_fondo) : "—"}</td>
              <td className={celda}>
                <Link href={`/admin/cobranza/unidad/${encodeURIComponent(f.unidad)}`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                  Ver cuotas
                </Link>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>
    </>
  );
}
