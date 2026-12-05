import { contextoRol } from "@/lib/contexto";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { avisarPaquete, avisarVisita, cancelarVisita } from "../acciones";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { PaseQR } from "./pase";
import { CompartirPase } from "./compartir";
import { Miniatura } from "@/app/miniatura";
import { urlsFirmadas } from "@/lib/fotos";
import { AvisoBloqueo, cargarBloqueo, estaBloqueada } from "../bloqueo";
import { Actualizar } from "@/app/actualizar";

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };

const TONO_PAQUETE: Record<string, string> = { esperado: "ambar", recibido: "azul", entregado: "verde", no_recibido: "rojo" };

export default async function Visitas({ searchParams }: { searchParams: Promise<{ bloqueo?: string }> }) {
  const { bloqueo: mensajeBloqueo } = await searchParams;
  const { supabase, user, unidad, condominioId } = await contextoRol(["residente"]);
  const bloqueo = await cargarBloqueo(supabase, condominioId, unidad);
  const hoy = hoyISO();
  const [{ data: visitas }, { data: paquetes }] = await Promise.all([
    // A los 7 días dejan de verse las visitas pasadas y los paquetes ya entregados (se conservan para la administración según la retención).
    supabase.from("visitas").select("*").eq("residente_id", user.id).or(`creado_en.gte.${haceDias(7)},fecha.gte.${hoy}`).order("fecha", { ascending: false }).limit(20),
    supabase.from("paquetes").select("*").or(`residente_id.eq.${user.id},unidad.eq.${unidad ?? "-"}`).or(`creado_en.gte.${haceDias(7)},estado.in.(esperado,recibido)`).order("creado_en", { ascending: false }).limit(10),
  ]);

  const fotos = await urlsFirmadas(supabase, (paquetes ?? []).map((p) => p.foto_url));

  return (
    <>
      <h1 className="sr-only">Visitas y paquetes</h1>
      {/* Mientras haya un pase pendiente, la pantalla se actualiza sola para retirar el QR cuando la visita ingresa. */}
      {visitas?.some((v) => v.estado === "pendiente") && <Actualizar />}
      <AvisoBloqueo b={bloqueo} />
      {mensajeBloqueo && !estaBloqueada(bloqueo) && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{mensajeBloqueo}</p>}
      {!estaBloqueada(bloqueo) && (
      <Tarjeta titulo="Avisar una visita">
        <form action={avisarVisita} className="space-y-3">
          <label className="block text-sm font-semibold">
            Nombre del visitante
            <input name="visitante" required className={campo} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Fecha
              <input name="fecha" type="date" min={hoy} defaultValue={hoy} required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Horario
              <input name="horario" placeholder="18:00–22:00" className={campo} />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Vehículo (opcional)
            <input name="vehiculo" placeholder="Placas y modelo" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Tipo
            <select name="tipo" className={campo}>
              <option value="unica">Visita única</option>
              <option value="recurrente">Recurrente</option>
              <option value="proveedor">Proveedor</option>
            </select>
          </label>
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Generando…">Generar pase</BotonEnvio>
        </form>
      </Tarjeta>
      )}

      {!visitas?.length && <p className="text-sm text-mute">Aún no has avisado visitas.</p>}
      {visitas?.map((v) => (
        <Tarjeta key={v.id}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-extrabold">{v.visitante}</p>
              <p className="text-sm text-mute">
                {fechaCorta(`${v.fecha}T12:00:00`)}
                {v.horario ? ` · ${v.horario}` : ""}
              </p>
            </div>
            <Etiqueta tono={TONO[v.estado]}>{v.estado === "ingreso" ? (v.salida_en ? "Se retiró" : "Ya ingresó") : v.estado}</Etiqueta>
          </div>
          {v.estado === "pendiente" && (
            <div className="mt-3 space-y-3">
              <PaseQR codigo={v.codigo} />
              <CompartirPase codigo={v.codigo} visitante={v.visitante} fecha={fechaCorta(`${v.fecha}T12:00:00`)} />
              <form action={cancelarVisita.bind(null, v.id)}>
                <BotonConfirmar mensaje={`¿Cancelar el pase de ${v.visitante}? El QR dejará de funcionar.`} className="min-h-11 w-full border-2 border-navy text-sm font-extrabold">Cancelar pase</BotonConfirmar>
              </form>
            </div>
          )}
        </Tarjeta>
      ))}

      <span id="paquetes" className="block scroll-mt-[calc(6rem+env(safe-area-inset-top))]" />
      {!estaBloqueada(bloqueo) && (
      <Tarjeta titulo="Avisar un paquete">
        <form action={avisarPaquete} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Mensajería
              <input name="mensajeria" placeholder="DHL, Estafeta…" className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Guía
              <input name="guia" className={campo} />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Fecha estimada
            <input name="fecha_estimada" type="date" min={hoy} className={campo} />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">¿Cómo lo recibes?</legend>
            {[
              ["puerta", "Autorizo acceso y entrega en la puerta de mi casa"],
              ["vigilancia", "Atenderé a la paquetería en vigilancia (vigilancia no recibe el paquete)"],
              ["llamar", "Llamar cuando llegue. Si no contestas, el paquete no se recibe"],
            ].map(([v, t], i) => (
              <label key={v} className="flex min-h-11 items-start gap-3 border-2 border-navy p-2 text-sm">
                <input type="radio" name="modo" value={v} defaultChecked={i === 0} className="mt-1 size-4 accent-[#8cc56f]" />
                {t}
              </label>
            ))}
          </fieldset>
          <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Enviando…">Enviar aviso</BotonEnvio>
        </form>
      </Tarjeta>
      )}

      {!paquetes?.length && <p className="text-sm text-mute">Aún no tienes paquetes registrados.</p>}
      {paquetes?.map((p) => (
        <Tarjeta key={p.id}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-extrabold">{p.mensajeria ?? "Paquete"}</p>
              <p className="font-mono text-sm text-mute">{p.guia ?? "Sin guía"}</p>
            </div>
            <Etiqueta tono={TONO_PAQUETE[p.estado]}>
              {p.cierre_automatico ? "venció sin llegar" : p.estado.replace("_", " ")}
            </Etiqueta>
          </div>
          <Miniatura url={fotos.get(p.foto_url ?? "")} alt="Foto de tu paquete a su llegada" />
        </Tarjeta>
      ))}
    </>
  );
}
