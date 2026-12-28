import { Enlace as Link } from "@/app/enlace";
import { createClient } from "@/lib/supabase/server";
import { ahoraMs, fechaCorta, fechaHora } from "@/lib/fechas";
import { PLANES_CONDOMINIO } from "@/lib/modulos";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Datos, Etiqueta, Tabla } from "@/app/admin/ui";
import { guardarConfigPrueba, marcarCliente } from "../pruebas-acciones";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Pruebas · Panel maestro" };

type Alta = {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  condominio: string;
  unidades: number | null;
  plan: string;
  dias: number;
  estado: "pendiente_correo" | "activa" | "vencida" | "convertida";
  condominio_id: string | null;
  inicia_en: string | null;
  vence_en: string | null;
  error: string | null;
  creado_en: string;
};

const ESTADOS: Record<Alta["estado"], { texto: string; tono: string }> = {
  pendiente_correo: { texto: "Sin confirmar correo", tono: "ambar" },
  activa: { texto: "En prueba", tono: "verde" },
  vencida: { texto: "Vencida", tono: "rojo" },
  convertida: { texto: "Cliente", tono: "azul" },
};

const DIA = 24 * 3600 * 1000;

export default async function Pruebas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string }> }) {
  const { ok, error, estado } = await searchParams;
  const filtro = estado && estado in ESTADOS ? (estado as Alta["estado"]) : null;
  const supabase = await createClient();
  const [{ data: config }, { data }] = await Promise.all([
    supabase.from("prueba_config").select("dias, plan, abierta, actualizado_en").eq("id", true).maybeSingle(),
    supabase.from("altas_prueba").select("*").order("creado_en", { ascending: false }).limit(500),
  ]);
  const altas = (data ?? []) as Alta[];
  const cuenta = (e: Alta["estado"]) => altas.filter((a) => a.estado === e).length;
  const lista = filtro ? altas.filter((a) => a.estado === filtro) : altas;
  const ahora = ahoraMs();

  return (
    <div className="space-y-8">
      <Aviso ok={ok} error={error} />
      <h2 className="sr-only">Altas de prueba</h2>

      <form action={guardarConfigPrueba} className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-3">
        <h3 className="text-xl md:col-span-3">Prueba gratis</h3>
        <label className="block text-sm font-semibold">
          Días de prueba
          <input name="dias" type="number" min={1} max={90} required defaultValue={config?.dias ?? 14} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Plan durante la prueba
          <select key={config?.plan ?? "premium"} name="plan" defaultValue={config?.plan ?? "premium"} className={`${campo} capitalize`}>
            {PLANES_CONDOMINIO.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-3 self-end font-semibold">
          <input type="checkbox" name="abierta" defaultChecked={config?.abierta ?? true} className="size-5 accent-[#8cc56f]" />
          Abierta: cualquiera puede darse de alta en /prueba
        </label>
        <p className="text-sm text-mute md:col-span-2">
          Los cambios aplican a las altas nuevas; las pruebas que ya empezaron conservan su plazo. Al vencer, el condominio se suspende y sus datos
          se conservan.
        </p>
        <BotonEnvio className={`${botonPrimario} md:justify-self-end`}>Guardar</BotonEnvio>
      </form>

      <Datos
        datos={[
          ["Altas registradas", altas.length],
          ["En prueba", cuenta("activa")],
          ["Sin confirmar correo", cuenta("pendiente_correo")],
          ["Vencidas", cuenta("vencida")],
        ]}
      />

      <nav aria-label="Filtrar altas" className="flex flex-wrap gap-2">
        <Link href="/maestro/pruebas" aria-current={!filtro ? "page" : undefined} className={`${botonSecundario} inline-flex items-center ${!filtro ? "bg-green text-tinta-fija" : ""}`}>
          Todas
        </Link>
        {(Object.keys(ESTADOS) as Alta["estado"][]).map((e) => (
          <Link
            key={e}
            href={`/maestro/pruebas?estado=${e}`}
            aria-current={filtro === e ? "page" : undefined}
            className={`${botonSecundario} inline-flex items-center ${filtro === e ? "bg-green text-tinta-fija" : ""}`}
          >
            {ESTADOS[e].texto} ({cuenta(e)})
          </Link>
        ))}
      </nav>

      <Tabla columnas={["Alta", "Nombre", "Correo", "Teléfono", "Condominio", "Viviendas", "Estado", "Vence", ""]} vacio="Aún no hay altas de prueba.">
        {lista.map((a) => {
          const restan = a.vence_en ? Math.ceil((Date.parse(a.vence_en) - ahora) / DIA) : null;
          return (
            <tr key={a.id}>
              <FilaCorta titulo={a.condominio} detalle={`${a.nombre} · ${fechaCorta(a.creado_en)}`} estado={<Etiqueta tono={ESTADOS[a.estado].tono}>{ESTADOS[a.estado].texto}</Etiqueta>} />
              <td className={celda}>{fechaHora(a.creado_en)}</td>
              <td className={`${celda} font-extrabold`}>{a.nombre}</td>
              <td className={`${celda} break-all`}>
                <a href={`mailto:${a.correo}`} className="underline">
                  {a.correo}
                </a>
              </td>
              <td className={celda}>
                <a href={`tel:${a.telefono}`} className="underline">
                  {a.telefono}
                </a>
              </td>
              <td className={celda}>
                {a.condominio_id ? (
                  <Link href={`/maestro/condominios/${a.condominio_id}`} className="underline">
                    {a.condominio}
                  </Link>
                ) : (
                  a.condominio
                )}
                <span className="block text-xs capitalize text-mute">Plan {a.plan} · {a.dias} días</span>
                {a.error && <span className="block text-xs text-red">No se pudo crear: {a.error}</span>}
              </td>
              <td className={celda}>{a.unidades ?? "—"}</td>
              <td className={celda}>
                <Etiqueta tono={ESTADOS[a.estado].tono}>{ESTADOS[a.estado].texto}</Etiqueta>
              </td>
              <td className={celda}>
                {a.vence_en ? (
                  <>
                    {fechaCorta(a.vence_en)}
                    {a.estado === "activa" && restan !== null && (
                      <span className="block text-xs text-mute">{restan > 0 ? `Faltan ${restan} ${restan === 1 ? "día" : "días"}` : "Vence hoy"}</span>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className={celda}>
                {(a.estado === "activa" || a.estado === "vencida") && (
                  <form action={marcarCliente.bind(null, a.id)}>
                    <BotonConfirmar
                      mensaje={`¿Marcar «${a.condominio}» como cliente? Su prueba dejará de vencer.${a.estado === "vencida" ? " Recuerda reactivarlo en Condominios." : ""}`}
                      className={botonSecundario}
                    >
                      Marcar cliente
                    </BotonConfirmar>
                  </form>
                )}
              </td>
            </tr>
          );
        })}
      </Tabla>
    </div>
  );
}
