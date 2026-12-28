import { redirect } from "next/navigation";
import { Enlace as Link } from "@/app/enlace";
import { AZUL, NARANJA, NEUTRO, Tarjeta } from "@/app/piezas-informe";
import { Renglon, Renglones } from "@/app/renglon";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO, ultimosMeses } from "@/lib/fechas";
import { nombreMesLargo } from "@/lib/informe-residentes";
import { leerUso, type FallaUso } from "@/lib/posthog";
import { Titulo } from "../ui";

export const metadata = { title: "Uso de la aplicación · Administración" };

const FALLAS: Record<FallaUso, string> = {
  "sin-llaves": "Falta conectar PostHog: sus tres llaves todavía no están en el servidor. Mientras tanto no se registra nada.",
  llave: "PostHog no aceptó las llaves. Revisa que la cuenta sea de la Unión Europea, que el número de proyecto sea el correcto y que la llave personal pueda leer consultas.",
  limite: "PostHog recibió demasiadas consultas seguidas. Vuelve a abrir esta pantalla en unos minutos.",
  "sin-respuesta": "PostHog no contestó. Vuelve a abrir esta pantalla en unos minutos.",
};
const num = (n: number) => n.toLocaleString("es-MX");
const cuantos = (n: number, uno: string, varios: string) => `${num(n)} ${n === 1 ? uno : varios}`;

/** Estadísticas de uso del condominio. SOLO el Presidente: ni los demás administradores, ni el comité, ni otro rol. */
export default async function UsoAplicacion({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes: pedido } = await searchParams;
  const { condominioId, condominio, presidente } = await contextoAdmin();
  if (!presidente) redirect("/admin");

  const [anterior, actual] = ultimosMeses(2);
  const mes = pedido === anterior ? anterior : actual;
  const r = await leerUso(condominioId, mes);

  return (
    <div className="max-w-3xl">
      <Titulo>Uso de la aplicación</Titulo>
      <p className="-mt-4 mb-4 text-sm text-mute">Qué tanto se usa Condomia en {condominio.nombre}. Dentro de Condomia solo la ve el Presidente.</p>
      <nav aria-label="Mes" className="mb-4 flex gap-2">
        {[actual, anterior].map((m) => (
          <Link key={m} href={`/admin/uso?mes=${m}`} aria-current={m === mes ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold ${m === mes ? "bg-green text-tinta-fija" : "bg-surface"}`}>
            {nombreMesLargo(m)}
          </Link>
        ))}
      </nav>
      {"falla" in r ? (
        <p role="status" className="mb-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">{FALLAS[r.falla]}</p>
      ) : !r.uso.vistas ? (
        <p className="mb-4 rounded-xl border border-line bg-surface p-4 text-sm">Todavía no hay registros de {nombreMesLargo(mes)}. Aparecen unos minutos después de que alguien abre una pantalla.</p>
      ) : (
        <Cifras uso={r.uso} />
      )}
      <Renglones className="mt-4">
        <Renglon titulo="Qué se registra y qué no" detalle="Sin nombres, casas ni cuentas">
          <p>
            <strong>Se registra</strong> cada vez que se abre una pantalla: el nombre de la pantalla, el grupo (residentes, administración, vigilancia u otros), si fue en celular o computadora, este condominio, la hora y un número al azar del aparato que cambia cada mes.
          </p>
          <p className="mt-2">
            <strong>No se registra</strong> quién fue, de qué casa, su correo, sus adeudos, lo que escribe, dónde toca, sus fotos ni la dirección completa de la pantalla. Tampoco se graba la pantalla.
          </p>
          <p className="mt-2">Se cuentan aparatos, no personas: quien usa celular y computadora cuenta dos veces. No aparece quien pidió a su navegador que no lo rastreen.</p>
        </Renglon>
      </Renglones>
    </div>
  );
}

function Cifras({ uso }: { uso: Extract<Awaited<ReturnType<typeof leerUso>>, { uso: unknown }>["uso"] }) {
  const residentes = uso.grupos.find((g) => g.grupo === "residentes");
  const max = Math.max(1, ...uso.dias.map((d) => d.vistas));
  const mejor = uso.dias.reduce((a, b) => (b.vistas > a.vistas ? b : a));
  const dia = (iso: string) => Number(iso.slice(8, 10));
  const hoy = hoyISO();
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Tarjeta rotulo="Aparatos de residentes" valor={num(residentes?.aparatos ?? 0)} nota="Abrieron Condomia en el mes" color={AZUL} />
        <Tarjeta rotulo="Pantallas abiertas" valor={num(uso.vistas)} nota="Entre todos los grupos" color={NARANJA} />
        <Tarjeta rotulo="Desde un celular" valor={`${Math.round((uso.celular / uso.vistas) * 100)} %`} nota="De las pantallas abiertas" color={NEUTRO} />
      </div>

      <section className="mt-6">
        <h2 className="text-lg">Pantallas abiertas por día</h2>
        <p className="text-sm text-mute">El día con más uso fue el {dia(mejor.dia)}, con {num(mejor.vistas)}.</p>
        <div className="mt-3 flex h-36 items-end gap-0.5 border-b border-navy" aria-hidden>
          {uso.dias.map((d) => (
            <div key={d.dia} className="group relative flex h-full flex-1 items-end hover:bg-track">
              <span className="block w-full rounded-t bg-blue" style={{ height: `${(d.vistas / max) * 100}%`, minHeight: d.vistas ? 2 : 0 }} />
              <span className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg border border-line bg-surface px-2 py-1 text-xs shadow-lg group-hover:block ${dia(d.dia) > uso.dias.length / 2 ? "right-0" : "left-0"}`}>
                <strong className="tabular-nums">{num(d.vistas)}</strong> · día {dia(d.dia)}{d.dia === hoy ? " (hoy)" : ""}
              </span>
            </div>
          ))}
        </div>
        <div className="flex gap-0.5 pt-1 text-center text-xs text-mute" aria-hidden>
          {uso.dias.map((d, i) => (
            <span key={d.dia} className="w-0 flex-1 overflow-visible whitespace-nowrap">{i === 0 || dia(d.dia) % 5 === 0 ? dia(d.dia) : ""}</span>
          ))}
        </div>
      </section>

      <h2 className="mb-2 mt-6 text-lg">Quién la usa y qué abre</h2>
      <Renglones>
        {uso.grupos.map((g) => {
          const tope = Math.max(1, ...g.pantallas.map((p) => p.vistas));
          return (
            <Renglon key={g.grupo} titulo={g.nombre} detalle={cuantos(g.aparatos, "aparato", "aparatos")} valor={cuantos(g.vistas, "pantalla", "pantallas")}>
              <ul>
                {g.pantallas.map((p, i) => (
                  <li key={`${p.nombre}-${i}`} className="py-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{p.nombre}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{num(p.vistas)}</span>
                    </span>
                    <span aria-hidden className="mt-0.5 block h-2 rounded-r bg-track">
                      <span className="block h-full rounded-r bg-blue" style={{ width: `${(p.vistas / tope) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </Renglon>
          );
        })}
        <Renglon titulo="Números por día" detalle="La gráfica de arriba, en números">
          <ul className="columns-2 gap-6 tabular-nums sm:columns-3">
            {uso.dias.map((d) => <li key={d.dia} className="flex justify-between gap-3 border-b border-line py-1"><span className="text-mute">Día {dia(d.dia)}</span><span className="font-semibold">{num(d.vistas)}</span></li>)}
          </ul>
        </Renglon>
      </Renglones>
    </>
  );
}
