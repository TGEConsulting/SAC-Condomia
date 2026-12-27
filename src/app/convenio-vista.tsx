import { Etiqueta } from "@/app/admin/ui";
import { fechaDia, fechaPago, sumarDias, type Convenio } from "@/lib/convenios";
import { mxn } from "@/lib/finanzas";

/** Renglones de dato y valor; el último puede ir como total. */
export function Desglose({ filas, total }: { filas: [string, React.ReactNode][]; total?: [string, React.ReactNode] }) {
  return (
    <dl className="space-y-1 text-sm">
      {filas.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 py-1">
          <dt>{k}</dt>
          <dd className="text-right font-bold tabular-nums">{v}</dd>
        </div>
      ))}
      {total && (
        <div className="flex items-baseline justify-between gap-3 border-t-2 border-navy pt-3 text-base font-extrabold">
          <dt>{total[0]}</dt>
          <dd className="text-right tabular-nums">{total[1]}</dd>
        </div>
      )}
    </dl>
  );
}

export function filasAdeudo(o: { cuotas: number; recargos: number; fondo: number }): [string, string][] {
  return ([["Cuotas", o.cuotas], ["Recargos", o.recargos], ["Fondo de reserva", o.fondo]] as [string, number][]).filter(([, v]) => v > 0.009).map(([k, v]) => [k, mxn(v)]);
}

export function AvanceConvenio({ c }: { c: Convenio }) {
  const porcentaje = Math.min(100, Math.round((c.avance / c.adeudo) * 100));
  return (
    <div>
      <p className="font-extrabold">
        {c.pagos_hechos} de {c.num_pagos} pagos hechos
      </p>
      <div role="progressbar" aria-valuenow={porcentaje} aria-valuemin={0} aria-valuemax={100} aria-label="Parte del adeudo ya pagada" className="mt-2 h-3 overflow-hidden rounded-full bg-track">
        <div className="h-full bg-green" style={{ width: `${porcentaje}%` }} />
      </div>
      <div className="mt-2">
        <Desglose filas={[["Pagado", mxn(c.avance)], ["Falta", mxn(c.falta)]]} />
      </div>
    </div>
  );
}

export function CalendarioConvenio({ c }: { c: Convenio }) {
  const siguiente = c.pagos.find((p) => !p.pagado)?.numero;
  const vigente = c.estado === "autorizado";
  return (
    <ol className="divide-y divide-line text-sm">
      {c.pagos.map((p) => (
        <li key={p.numero} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
          <span className="tabular-nums">
            {fechaPago(p.vence)} · <strong>{mxn(p.monto)}</strong>
          </span>
          {p.pagado ? <Etiqueta tono="verde">Pagado</Etiqueta> : p.atrasado ? <Etiqueta tono="rojo">No aparece</Etiqueta> : vigente && p.numero === siguiente ? <Etiqueta tono="ambar">Sigue</Etiqueta> : <Etiqueta tono="gris">Por venir</Etiqueta>}
        </li>
      ))}
    </ol>
  );
}

/** Qué pasa hoy con el convenio, en una frase. `casa`: se le habla a la casa; si no, a la administración. */
export function estadoEnPalabras(c: Convenio, casa: boolean): { tono: "verde" | "ambar" | "rojo" | "neutro"; titulo: string; texto: string } {
  const primero = c.pagos[0];
  const atrasado = c.pagos.find((p) => p.atrasado);
  const corte = c.limite ? sumarDias(c.limite, 1) : null;
  switch (c.situacion) {
    case "solicitado":
      return c.origen === "administracion" && !c.papel_ruta
        ? { tono: "ambar", titulo: "Falta el papel firmado.", texto: "Imprime el convenio, que lo firme el propietario y sube aquí la foto o el PDF. Después se puede autorizar." }
        : casa
          ? { tono: "neutro", titulo: "Convenio enviado.", texto: `Falta que lo autorice el ${c.casa_del_presidente ? "Secretario" : "Presidente"}. Te avisamos en cuanto conteste.` }
          : { tono: "ambar", titulo: "Por autorizar.", texto: `Lo decide el ${c.casa_del_presidente ? "Secretario, porque es la casa del Presidente" : "Presidente"}.${c.casa_del_presidente && !c.hay_secretario ? " Todavía no hay un Secretario nombrado: se nombra en Usuarios." : ""}` };
    case "contrapropuesta":
      return casa
        ? { tono: "ambar", titulo: "Te proponen otro plan.", texto: `${c.prop_num_pagos} pagos, el día ${c.prop_dia} de cada mes.${c.prop_motivo ? ` Motivo: ${c.prop_motivo}` : ""} Si te conviene, fírmalo aquí abajo.` }
        : { tono: "neutro", titulo: "Se propuso otro plan.", texto: `${c.prop_num_pagos} pagos, el día ${c.prop_dia} de cada mes. Falta que la casa lo firme.` };
    case "por_primer_pago":
      return { tono: "ambar", titulo: "Convenio autorizado.", texto: `${casa ? "Tus servicios se reactivan" : "Los servicios se reactivan"} cuando se registre el primer pago: ${mxn(primero.monto)}, a más tardar el ${fechaDia(primero.vence)}.${c.atraso_nuevas > 0.009 ? ` También ${casa ? "te falta" : "falta"} una cuota nueva por ${mxn(c.atraso_nuevas)}.` : ""}` };
    case "al_corriente":
      return { tono: "verde", titulo: "Convenio al corriente.", texto: casa ? "Tus reservaciones, pases y paquetería están activos." : "La casa no está bloqueada." };
    case "en_revision":
      return { tono: "neutro", titulo: casa ? "Tu pago está en revisión." : "Hay un pago avisado sin revisar.", texto: "El bloqueo espera a que Administración lo confirme." };
    case "atrasado": {
      const que = atrasado ? `${casa ? "Tu" : "El"} pago del ${fechaDia(atrasado.vence)} no aparece.` : "Falta una cuota nueva.";
      return { tono: "ambar", titulo: que, texto: `${casa ? "Tienes" : "Hay"} hasta el ${fechaDia(c.limite!)}. Si no se registra, el ${fechaDia(corte!)} ${c.liberado ? `se suspenden otra vez ${casa ? "tus" : "sus"} reservaciones, pases y paquetería.` : "se cancela el convenio."}` };
    }
    case "vencido":
    case "incumplido":
      return c.bloqueada
        ? { tono: "rojo", titulo: casa ? "Servicios suspendidos otra vez." : "La casa volvió a quedar bloqueada.", texto: c.motivo && c.estado === "incumplido" ? c.motivo : `Pasaron los días de espera y faltan ${mxn(c.atraso)}.` }
        : { tono: "neutro", titulo: "El convenio terminó sin cumplirse.", texto: `${c.motivo ?? ""} ${casa ? "Tu casa" : "La casa"} no está bloqueada hoy.` };
    case "rechazado":
      return { tono: "rojo", titulo: "Convenio no autorizado.", texto: c.motivo ?? "" };
    case "cancelado":
      return { tono: "neutro", titulo: "Convenio cancelado.", texto: c.motivo ?? "" };
    case "cumplido":
      return { tono: "verde", titulo: "Convenio cumplido.", texto: casa ? "Terminaste de pagar tu convenio. Gracias." : "La casa terminó de pagar." };
  }
}

const FONDO = { verde: "bg-green-soft", ambar: "bg-amber-soft", rojo: "bg-red-soft", neutro: "bg-surface" };

export function EstadoConvenio({ c, casa = false }: { c: Convenio; casa?: boolean }) {
  const e = estadoEnPalabras(c, casa);
  return (
    <p role={e.tono === "rojo" ? "alert" : "status"} className={`rounded-xl border-2 ${e.tono === "rojo" ? "border-red" : "border-navy"} ${FONDO[e.tono]} p-4 text-sm`}>
      <strong className={e.tono === "rojo" ? "text-red" : ""}>{e.titulo}</strong> {e.texto}
    </p>
  );
}

/** Lo que falta cuando hay atraso: separa el pago del convenio de las cuotas nuevas. */
export function FaltaConvenio({ c }: { c: Convenio }) {
  if (c.atraso <= 0.009) return null;
  return <Desglose filas={[["Pago del convenio", c.atraso_plan > 0.009 ? mxn(c.atraso_plan) : "Pagado"], ["Cuotas nuevas", c.atraso_nuevas > 0.009 ? mxn(c.atraso_nuevas) : "Pagadas"]]} total={["Falta", mxn(c.atraso)]} />;
}
