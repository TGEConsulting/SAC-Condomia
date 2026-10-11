import { contextoRol } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { noContesto, registrarLlegada } from "../acciones";

const MODO: Record<string, string> = {
  puerta: "Autorizó entrega en su puerta",
  vigilancia: "Atenderá a la paquetería en vigilancia. No recibir el paquete.",
  llamar: "Llamar al residente cuando llegue",
};

const TONO: Record<string, string> = { recibido: "azul", entregado: "verde", no_recibido: "rojo" };

export default async function Paquetes() {
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const [{ data: esperados }, { data: recientes }] = await Promise.all([
    supabase.from("paquetes").select("*").eq("condominio_id", condominioId).eq("estado", "esperado").order("creado_en", { ascending: false }),
    supabase.from("paquetes").select("*").eq("condominio_id", condominioId).neq("estado", "esperado").order("llegada_en", { ascending: false }).limit(8),
  ]);

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Paquetes esperados
        <span className="bg-orange px-3 py-1 text-lg text-[#132c4b]">{esperados?.length ?? 0}</span>
      </h1>

      {esperados?.length ? (
        esperados.map((p) => (
          <section key={p.id} className="space-y-2 border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">Unidad {p.unidad ?? "—"}</p>
                <p className="text-sm">{p.mensajeria ?? "Mensajería sin indicar"}</p>
                <p className="font-mono text-xs text-mute">{p.guia ?? "Sin guía"}</p>
              </div>
              {p.fecha_estimada && <span className="text-xs text-mute">Estimado {fechaCorta(`${p.fecha_estimada}T12:00:00`)}</span>}
            </div>
            <p className={`p-2 text-sm font-semibold ${p.modo === "vigilancia" ? "bg-amber-soft text-amber" : "bg-blue-soft text-blue"}`}>
              {MODO[p.modo]}
            </p>
            <form action={registrarLlegada.bind(null, p.id)} className="space-y-2">
              <FotoInput name="foto" condominioId={condominioId} carpeta="paquetes" etiqueta="Foto del paquete (opcional)" />
              <button className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">
                Registrar llegada
              </button>
            </form>
            {p.modo === "llamar" && (
              <form action={noContesto.bind(null, p.id)}>
                <button className="min-h-11 w-full border-2 border-navy px-3 text-sm font-extrabold">No contestó</button>
              </form>
            )}
          </section>
        ))
      ) : (
        <p className="border-2 border-navy bg-surface p-4 text-mute">No hay paquetes esperados.</p>
      )}

      {!!recientes?.length && (
        <>
          <h2 className="text-lg">Recientes</h2>
          <ul className="space-y-2">
            {recientes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 border-2 border-navy bg-surface p-3 text-sm">
                <span>
                  Unidad {p.unidad ?? "—"} · {p.mensajeria ?? "Paquete"}
                  {p.llegada_en && <span className="block text-xs text-mute">{fechaHora(p.llegada_en)}</span>}
                </span>
                <Etiqueta tono={TONO[p.estado]}>
                  {p.estado.replace("_", " ")}
                </Etiqueta>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
