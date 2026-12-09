import { Bell, CalendarDays, ChartColumn, ChevronRight, CircleUser, HandCoins, House, Megaphone, Package, QrCode, TriangleAlert, User } from "lucide-react";
import { InformeEjemplo } from "./informe";

const ACCESOS = [
  { nombre: "Visitas", Icono: User },
  { nombre: "Paquetería", Icono: Package },
  { nombre: "Reservaciones", Icono: CalendarDays },
  { nombre: "Incidencias", Icono: TriangleAlert },
];

const BARRA = [
  { nombre: "Inicio", Icono: House },
  { nombre: "Visitas", Icono: QrCode },
  { nombre: "Programa", Icono: CalendarDays },
  { nombre: "Comunidad", Icono: Megaphone },
  { nombre: "Cuenta", Icono: CircleUser },
];

/** El inicio del residente en su teléfono. Acompaña al informe en la portada: lo que ve el comité y lo que ve cada casa. */
export function TelefonoResidente() {
  return (
    <figure className="w-[13.5rem] shrink-0 rounded-[2rem] border-[5px] border-[#0a1626] bg-[#0a1626] shadow-2xl">
      <div className="overflow-hidden rounded-[1.6rem] bg-[#0c1d33] text-white">
        <div className="flex items-center gap-2 rounded-b-2xl bg-[#e8eef5] px-3 pb-2.5 pt-3 text-[#132c4b]">
          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#132c4b] text-[#8cc56f]">
            <House size={15} />
          </span>
          <p className="min-w-0 flex-1 leading-tight">
            <span className="block text-[0.55rem] text-[#4a5d75]">SAC Condomia</span>
            <span className="block truncate text-[0.7rem] font-extrabold">Tu condominio · 12</span>
          </p>
          <span className="relative shrink-0">
            <Bell size={15} aria-hidden />
            <span className="telefono-aviso absolute -right-1.5 -top-1.5 grid size-3.5 place-items-center rounded-full bg-orange text-[0.5rem] font-extrabold">3</span>
          </span>
        </div>

        <div className="space-y-2 p-2.5">
          <ul className="grid grid-cols-2 gap-2">
            {ACCESOS.map(({ nombre, Icono }) => (
              <li key={nombre} className="grid place-items-center gap-1 rounded-xl bg-[#7cc76a] py-3 text-[#132c4b]">
                <Icono size={17} aria-hidden />
                <span className="text-[0.62rem] font-extrabold">{nombre}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff8a1f] py-2.5 text-[0.7rem] font-extrabold text-[#132c4b]">
            <HandCoins size={15} aria-hidden />
            Avisar mi pago
          </p>
          <p className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#132c4b] px-2.5 py-2">
            <ChartColumn size={15} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[0.65rem] font-extrabold">Comité</span>
              <span className="block truncate text-[0.55rem] text-[#b9c6d6]">Reporte financiero del condominio</span>
            </span>
            <ChevronRight size={13} aria-hidden className="shrink-0" />
          </p>
          <div className="rounded-xl border border-white/15 bg-[#132c4b] px-2.5 py-2 leading-tight">
            <p className="text-[0.65rem] font-extrabold">Aviso</p>
            <p className="mt-1 text-[0.62rem] font-extrabold">Nuevo horario de alberca</p>
            <p className="text-[0.55rem] text-[#b9c6d6]">Hoy · Ver comunicados</p>
          </div>
        </div>

        <ul className="grid grid-cols-5 bg-[#132c4b] text-[0.48rem] font-semibold">
          {BARRA.map(({ nombre, Icono }, i) => (
            <li key={nombre} className={`grid place-items-center gap-0.5 py-2 ${i === 0 ? "rounded-tr-xl bg-[#7cc76a] text-[#132c4b]" : ""}`}>
              <Icono size={13} aria-hidden />
              {nombre}
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="sr-only">Pantalla de inicio del residente en la aplicación, con datos de ejemplo.</figcaption>
    </figure>
  );
}

/** El informe del comité y el teléfono del residente, juntos y flotando a destiempo. Va en la portada del sitio y en la de la aplicación. */
export function ImagenesPortada() {
  return (
    <div className="flex flex-col xl:flex-row xl:items-end">
      <div className="portada-flota min-w-0 flex-1 pb-3 pr-3">
        <InformeEjemplo />
      </div>
      <div className="portada-flota portada-flota-b relative z-10 -mt-6 self-end xl:-ml-8 xl:mt-0 xl:translate-y-8">
        <TelefonoResidente />
      </div>
    </div>
  );
}
