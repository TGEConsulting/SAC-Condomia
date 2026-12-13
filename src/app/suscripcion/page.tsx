import Link from "next/link";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, botonSecundario, Datos, Titulo } from "@/app/admin/ui";
import { centavosConIva, ETIQUETA_ESTADO, leerSuscripcion, modoSuscripciones, planDe, precioDe, suscripcionesConfiguradas, suscripcionViva } from "@/lib/suscripciones";
import { abrirPortal, cancelar, reanudar, suscribirse } from "./acciones";
import { contextoSuscripcion } from "./contexto";

const pesos = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" }) : "—");

export default async function Suscripcion({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { condominioId, condominio } = await contextoSuscripcion();
  const [plan, sus] = await Promise.all([planDe(condominio.plan), leerSuscripcion(condominioId)]);
  const configurado = suscripcionesConfiguradas();
  const viva = suscripcionViva(sus);
  const suspendido = condominio.estatus === "suspendido";
  const mensual = precioDe(plan, "mensual");
  const anual = mensual !== null ? precioDe(plan, "anual") : null;
  const conPrecio = mensual !== null;
  const conIva = (n: number) => pesos(centavosConIva(n) / 100);
  const esAnual = viva && sus?.periodicidad === "anual";

  return (
    <main className="suave mx-auto w-full max-w-2xl p-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:p-6">
      {!suspendido && (
        <Link href="/admin" className="inline-flex min-h-11 items-center text-sm underline">
          ← Volver al panel
        </Link>
      )}
      <Titulo>Suscripción a SAC Condomia</Titulo>
      <Aviso ok={ok} error={error} />

      {suspendido && (
        <p role="alert" className="mb-4 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
          {sus?.suspendido_por_pago
            ? `El acceso de ${condominio.nombre} está suspendido porque no se recibió el pago. En cuanto se confirme el pago se reactiva solo.`
            : `El acceso de ${condominio.nombre} está suspendido. Escribe a soporte de TGE Consulting para reactivarlo.`}
        </p>
      )}
      {configurado && modoSuscripciones() === "prueba" && (
        <p className="mb-4 border-2 border-navy bg-blue-soft p-3 text-sm font-semibold text-blue">Modo de prueba: no se cobra dinero real. Usa la tarjeta 4242 4242 4242 4242.</p>
      )}

      <Datos
        className="sm:grid-cols-2"
        datos={[
          ["Plan", plan?.nombre ?? condominio.plan],
          [esAnual ? "Pago anual (IVA incluido)" : "Mensualidad (IVA incluido)", sus?.monto && viva ? pesos(Number(sus.monto)) : conPrecio ? conIva(mensual!) : "A la medida"],
          ["Estado", ETIQUETA_ESTADO[sus?.estado ?? "sin_suscripcion"] ?? sus?.estado],
          [sus?.cancelar_al_final ? "Termina el" : "Próximo cobro", viva ? fecha(sus?.periodo_fin ?? null) : "—"],
        ]}
      />

      {!configurado ? (
        <p className="border-2 border-navy bg-surface p-4">El pago en línea de la suscripción aún no está disponible. Escribe a soporte para contratar.</p>
      ) : !viva ? (
        conPrecio ? (
          <div className="space-y-4 border-2 border-navy bg-surface p-5">
            <p>Paga con tarjeta el plan {plan!.nombre}. El cargo se repite en cada periodo y puedes cancelar cuando quieras.</p>
            <form action={suscribirse.bind(null, "mensual")} className="flex flex-wrap items-center justify-between gap-3 border border-line p-3">
              <p>
                <strong>Mensual:</strong> {pesos(mensual!)} al mes más IVA ({conIva(mensual!)} en total).
              </p>
              <BotonEnvio className={botonPrimario} pendiente="Abriendo el pago…">
                {suspendido ? "Pagar por mes y reactivar" : "Pagar por mes"}
              </BotonEnvio>
            </form>
            {anual !== null && (
              <form action={suscribirse.bind(null, "anual")} className="flex flex-wrap items-center justify-between gap-3 border border-line p-3">
                <p>
                  <strong>Anual:</strong> {pesos(anual)} al año más IVA ({conIva(anual)} en total).
                  {anual < mensual! * 12 && <span className="block text-sm text-mute">Equivale a {Math.round((anual / mensual!) * 10) / 10} mensualidades.</span>}
                </p>
                <BotonEnvio className={botonPrimario} pendiente="Abriendo el pago…">
                  {suspendido ? "Pagar por año y reactivar" : "Pagar por año"}
                </BotonEnvio>
              </form>
            )}
          </div>
        ) : (
          <p className="border-2 border-navy bg-surface p-4">Tu plan es a la medida y se cobra por cotización. Escribe a soporte para cualquier cambio.</p>
        )
      ) : (
        <div className="flex flex-wrap gap-3 border-2 border-navy bg-surface p-5">
          <form action={abrirPortal}>
            <BotonEnvio className={botonSecundario} pendiente="Abriendo…">
              Cambiar tarjeta y ver recibos
            </BotonEnvio>
          </form>
          {sus?.cancelar_al_final ? (
            <form action={reanudar}>
              <BotonEnvio className={botonPrimario} pendiente="Un momento…">
                Seguir con la suscripción
              </BotonEnvio>
            </form>
          ) : (
            <form action={cancelar}>
              <BotonConfirmar
                className={`${botonSecundario} text-red`}
                mensaje={`¿Cancelar la suscripción? ${condominio.nombre} conserva el acceso hasta el ${fecha(sus?.periodo_fin ?? null)}; después se suspende.`}
              >
                Cancelar suscripción
              </BotonConfirmar>
            </form>
          )}
        </div>
      )}
    </main>
  );
}
