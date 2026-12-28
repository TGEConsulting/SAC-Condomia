"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin, contextoPresidente } from "@/lib/contexto";
import { leerFondo } from "@/lib/fondos";
import { rutaValida } from "@/lib/fotos";
import { FRECUENCIAS, frecuenciaValida, tocaEnMes } from "@/lib/programa";
import { leerGastos, sinAcentos } from "@/lib/importar";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const numero = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(/[$,\s]/g, ""));
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const aviso = (ruta: string, tipo: "ok" | "error", mensaje: string): never =>
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${tipo}=${encodeURIComponent(mensaje)}`);
/** Solo se muestran al usuario los mensajes que levantó nuestra propia lógica (código P0001). */
const mensajeDe = (e: { code?: string; message: string } | null) =>
  e && e.code === "P0001" ? e.message : "No se pudo completar la operación.";

/** Fondo y proyecto elegidos en el formulario; el proyecto debe ser de este condominio. */
async function fondoDe(supabase: Awaited<ReturnType<typeof contextoAdmin>>["supabase"], condominioId: string, formData: FormData, ruta: string) {
  const f = leerFondo(texto(formData, "fondo"));
  if (f.proyecto_id) {
    const { data: p } = await supabase.from("proyectos").select("id").eq("id", f.proyecto_id).eq("condominio_id", condominioId).maybeSingle();
    if (!p) aviso(ruta, "error", "El proyecto no es de este condominio.");
  }
  return f;
}

// ---------------- Cuentas y otros ingresos ----------------

export async function crearCuenta(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nombre = texto(formData, "nombre");
  const tipo = texto(formData, "tipo") === "caja" ? "caja" : "banco";
  const saldo = numero(formData, "saldo_inicial") || 0;
  const fecha = texto(formData, "fecha_saldo");
  if (nombre.length < 2 || !fechaOk(fecha)) aviso("/admin/finanzas/cuentas", "error", "Revisa el nombre y la fecha del saldo.");
  const { error } = await supabase.from("cuentas").insert({ condominio_id: condominioId, nombre, tipo, saldo_inicial: saldo, fecha_saldo: fecha });
  revalidatePath("/admin/finanzas/cuentas");
  if (error) aviso("/admin/finanzas/cuentas", "error", "No se pudo crear la cuenta (¿ya existe una con ese nombre?).");
  aviso("/admin/finanzas/cuentas", "ok", "Cuenta creada.");
}

export async function actualizarCuenta(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const fecha = texto(formData, "fecha_saldo");
  if (!fechaOk(fecha)) aviso("/admin/finanzas/cuentas", "error", "Fecha inválida.");
  await supabase
    .from("cuentas")
    .update({
      nombre: texto(formData, "nombre"),
      saldo_inicial: numero(formData, "saldo_inicial") || 0,
      fecha_saldo: fecha,
      activa: formData.get("activa") === "on",
      banco: texto(formData, "banco") || null,
      titular: texto(formData, "titular") || null,
      clabe: /^\d{18}$/.test(texto(formData, "clabe")) ? texto(formData, "clabe") : null,
      recibe_pagos: formData.get("recibe_pagos") === "on",
    })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  revalidatePath("/admin/finanzas/cuentas");
  aviso("/admin/finanzas/cuentas", "ok", "Cuenta actualizada.");
}

export async function registrarIngreso(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const tipo = texto(formData, "tipo");
  const monto = numero(formData, "monto");
  const fecha = texto(formData, "fecha");
  const concepto = texto(formData, "concepto");
  if (!["pago_no_identificado", "cheque_devuelto", "prestamo", "pago_proveedor_devuelto", "mantenimiento", "fondo_reserva", "extraordinario", "multa", "tag", "reservacion_palapa", "otro"].includes(tipo) || !(monto > 0) || !fechaOk(fecha) || concepto.length < 2)
    aviso("/admin/finanzas/ingresos", "error", "Revisa el concepto, el monto y la fecha.");
  const cuenta = texto(formData, "cuenta") || null;
  const f = await fondoDe(supabase, condominioId, formData, "/admin/finanzas/ingresos");
  const { error } = await supabase
    .from("ingresos_varios")
    .insert({ condominio_id: condominioId, tipo, monto, fecha, concepto, cuenta_id: cuenta, registrado_por: user.id, fondo: f.fondo, proyecto_id: f.proyecto_id });
  revalidatePath("/admin/finanzas/ingresos");
  if (error) aviso("/admin/finanzas/ingresos", "error", "No se pudo registrar el ingreso.");
  aviso("/admin/finanzas/ingresos", "ok", "Ingreso registrado.");
}

export async function crearTraspaso(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const origen = texto(formData, "origen");
  const destino = texto(formData, "destino");
  const monto = numero(formData, "monto");
  const fecha = texto(formData, "fecha");
  if (!origen || !destino || origen === destino || !(monto > 0) || !fechaOk(fecha))
    aviso("/admin/finanzas/cuentas", "error", "Elige dos cuentas distintas, un monto y una fecha válidos.");
  const { error } = await supabase.from("traspasos").insert({
    condominio_id: condominioId, cuenta_origen: origen, cuenta_destino: destino, monto, fecha,
    concepto: texto(formData, "concepto") || null, registrado_por: user.id,
  });
  revalidatePath("/admin/finanzas/cuentas");
  if (error) aviso("/admin/finanzas/cuentas", "error", "No se pudo registrar el traspaso.");
  aviso("/admin/finanzas/cuentas", "ok", "Traspaso registrado.");
}

// ---------------- Unidades ----------------

export async function crearUnidad(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const numeroU = texto(formData, "numero");
  const cuota = numero(formData, "cuota_mensual") || 0;
  if (!numeroU || cuota < 0) aviso("/admin/cobranza/unidades", "error", "Escribe el número de unidad y una cuota válida.");
  const coef = texto(formData, "coeficiente");
  const { error } = await supabase
    .from("unidades")
    .insert({ condominio_id: condominioId, numero: numeroU, cuota_mensual: cuota, coeficiente: coef ? Number(coef) : null });
  revalidatePath("/admin/cobranza/unidades");
  if (error) aviso("/admin/cobranza/unidades", "error", "No se pudo crear la unidad (¿ya existe?).");
  aviso("/admin/cobranza/unidades", "ok", `Unidad ${numeroU} creada.`);
}

export async function actualizarUnidad(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const coef = texto(formData, "coeficiente");
  await supabase
    .from("unidades")
    .update({
      cuota_mensual: Math.max(0, numero(formData, "cuota_mensual") || 0),
      coeficiente: coef ? Number(coef) : null,
      activa: formData.get("activa") === "on",
      notas: texto(formData, "notas") || null,
      propietario: texto(formData, "propietario") || null,
    })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  revalidatePath("/admin/cobranza/unidades");
  aviso("/admin/cobranza/unidades", "ok", "Unidad actualizada.");
}

/** Importa o actualiza varias unidades. Cada línea: «número; cuota» (también acepta coma o tabulador). */
export async function importarUnidades(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const filas: { condominio_id: string; numero: string; cuota_mensual: number }[] = [];
  for (const linea of texto(formData, "lista").split(/\r?\n/)) {
    const partes = linea.split(/[;,\t]/).map((p) => p.trim());
    if (!partes[0] || /^(unidad|n[uú]mero)/i.test(partes[0])) continue;
    const cuota = Number((partes[1] ?? "0").replace(/[$\s]/g, "")) || 0;
    if (cuota < 0 || partes[0].length > 40) continue;
    filas.push({ condominio_id: condominioId, numero: partes[0], cuota_mensual: cuota });
  }
  if (!filas.length) aviso("/admin/cobranza/unidades", "error", "No se encontró ninguna unidad válida en la lista.");
  const unicas = [...new Map(filas.map((f) => [f.numero, f])).values()];
  const { error } = await supabase.from("unidades").upsert(unicas, { onConflict: "condominio_id,numero" });
  revalidatePath("/admin/cobranza/unidades");
  if (error) aviso("/admin/cobranza/unidades", "error", "No se pudo importar la lista.");
  aviso("/admin/cobranza/unidades", "ok", `${unicas.length} unidades importadas o actualizadas.`);
}

export async function aplicarCuotaATodas(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const cuota = numero(formData, "cuota_mensual");
  if (!(cuota >= 0)) aviso("/admin/cobranza/unidades", "error", "Cuota inválida.");
  await supabase.from("unidades").update({ cuota_mensual: cuota }).eq("condominio_id", condominioId).eq("activa", true);
  revalidatePath("/admin/cobranza/unidades");
  aviso("/admin/cobranza/unidades", "ok", "Se aplicó la misma cuota a todas las unidades activas.");
}

// ---------------- Cuotas: generación masiva ----------------

/** Genera la cuota ordinaria (o de fondo de reserva) de un mes para todas las unidades activas con cuota. */
export async function generarCuotasMes(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const mes = texto(formData, "periodo"); // AAAA-MM
  const tipo = texto(formData, "tipo") === "fondo_reserva" ? "fondo_reserva" : "ordinaria";
  const dia = Math.min(28, Math.max(1, Number(texto(formData, "dia")) || 10));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) aviso("/admin/cobranza", "error", "Elige un mes válido.");
  const periodo = `${mes}-01`;
  const [anio, m] = mes.split("-").map(Number);
  const nombreMes = new Date(Date.UTC(anio, m - 1, 1)).toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
  const { count } = await supabase.from("unidades").select("numero", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("activa", true).gt("cuota_mensual", 0);
  if (!count) aviso("/admin/cobranza", "error", "Primero captura tus unidades y su cuota mensual en Unidades.");
  // Monto opcional: si se captura, todas las unidades reciben ese monto; si no, cada una su cuota mensual
  const montoTexto = texto(formData, "monto");
  const monto = numero(formData, "monto");
  if (montoTexto && !(monto > 0)) aviso("/admin/cobranza", "error", "El monto debe ser mayor a cero.");
  const { data: nuevas, error } = montoTexto
    ? await supabase.rpc("generar_cuotas_mes_monto", { p_condominio: condominioId, p_periodo: periodo, p_dia: dia, p_tipo: tipo, p_concepto: texto(formData, "concepto") || null, p_monto: monto })
    : await supabase.rpc("generar_cuotas_mes", {
        p_condominio: condominioId,
        p_periodo: periodo,
        p_dia: dia,
        p_tipo: tipo,
        p_concepto: texto(formData, "concepto") || null,
      });
  revalidatePath("/admin/cobranza");
  if (error) aviso("/admin/cobranza", "error", "No se pudieron generar las cuotas.");
  const ya = (count ?? 0) - Number(nuevas ?? 0);
  aviso("/admin/cobranza", "ok", `Se generaron ${nuevas} cuotas de ${nombreMes}${ya > 0 ? ` (${ya} unidades ya la tenían)` : ""}.`);
}

/** Cuota extraordinaria para todas las unidades: monto igual, o un total repartido por coeficiente. */
export async function generarExtraordinaria(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const concepto = texto(formData, "concepto");
  const modo = texto(formData, "modo") === "coeficiente" ? "coeficiente" : "igual";
  const monto = numero(formData, "monto");
  const vence = texto(formData, "vence");
  if (concepto.length < 3 || !(monto > 0) || !fechaOk(vence)) aviso("/admin/cobranza", "error", "Revisa el concepto, el monto y la fecha de vencimiento.");
  const { data: unidades } = await supabase.from("unidades").select("numero, coeficiente").eq("condominio_id", condominioId).eq("activa", true);
  if (!unidades?.length) aviso("/admin/cobranza", "error", "Primero captura tus unidades.");
  const totalCoef = unidades!.reduce((s, u) => s + Number(u.coeficiente ?? 0), 0);
  if (modo === "coeficiente" && !(totalCoef > 0)) aviso("/admin/cobranza", "error", "Las unidades no tienen coeficiente capturado.");
  const proyecto = texto(formData, "proyecto") || null;
  if (proyecto) {
    const { data: p } = await supabase.from("proyectos").select("id").eq("id", proyecto).eq("condominio_id", condominioId).maybeSingle();
    if (!p) aviso("/admin/cobranza", "error", "El proyecto no es de este condominio.");
  }
  const filas = unidades!
    .map((u) => ({
      condominio_id: condominioId,
      unidad: u.numero,
      concepto,
      monto: modo === "igual" ? monto : Math.round(((monto * Number(u.coeficiente ?? 0)) / totalCoef) * 100) / 100,
      vence,
      periodo: `${vence.slice(0, 7)}-01`,
      tipo: "extraordinaria",
      proyecto_id: proyecto,
    }))
    .filter((f) => f.monto > 0);
  const { error } = await supabase.from("cuotas").insert(filas);
  revalidatePath("/admin/cobranza");
  if (error) aviso("/admin/cobranza", "error", "No se pudieron generar las cuotas extraordinarias.");
  aviso("/admin/cobranza", "ok", `Se generaron ${filas.length} cuotas extraordinarias.`);
}

// ---------------- Cuotas: pagos, edición y cancelación ----------------

export async function registrarPago(cuotaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  // Desde el estado de cuenta de la unidad («Cobrar») se vuelve a esa misma página.
  const volver = texto(formData, "volver");
  const ruta = /^\/admin\/cobranza\/unidad\/[^/?#]+$/.test(volver) ? volver : `/admin/cobranza/${cuotaId}`;
  const fecha = texto(formData, "fecha");
  if (!fechaOk(fecha)) aviso(ruta, "error", "Fecha inválida.");
  const delSaldo = texto(formData, "saldo_favor"); // "si" | "no" | "" (la unidad no tiene saldo a favor)
  if (delSaldo !== "si" && !texto(formData, "cuenta")) aviso(ruta, "error", "Elige la cuenta donde se depositó.");
  const { data: cuota } = await supabase.from("cuotas").select("monto, recargo, monto_pagado, estado").eq("id", cuotaId).eq("condominio_id", condominioId).maybeSingle();
  if (!cuota || cuota.estado === "cancelada") aviso(ruta, "error", "La cuota no existe o está cancelada.");
  const q = cuota!;
  let monto = numero(formData, "monto");
  if (!(monto > 0)) aviso(ruta, "error", "Escribe el monto del pago.");
  // El recargo se puede agregar, cambiar o quitar (0) al registrar el pago. Un recargo puesto a mano ya no se recalcula en automático.
  let nota = texto(formData, "nota");
  const actual = Number(q.recargo);
  const minimo = Math.round(Math.max(0, Number(q.monto_pagado) - Number(q.monto)) * 100) / 100; // parte del recargo ya pagada
  const escrito = texto(formData, "recargo_monto");
  const nuevo = escrito === "" ? actual : Math.round(numero(formData, "recargo_monto") * 100) / 100;
  if (!Number.isFinite(nuevo) || nuevo < 0) aviso(ruta, "error", "El recargo debe ser 0 o un monto positivo.");
  if (nuevo < minimo - 0.009) aviso(ruta, "error", `El recargo no puede ser menor a ${dinero(minimo)}: esa parte ya está pagada.`);
  if (Math.abs(nuevo - actual) > 0.009) {
    const saldoAntes = Number(q.monto) + actual - Number(q.monto_pagado);
    const saldoNuevo = Math.round((Number(q.monto) + nuevo - Number(q.monto_pagado)) * 100) / 100;
    if (saldoNuevo <= 0.009) aviso(ruta, "error", "Sin ese recargo la cuota ya queda saldada. Quítalo sin registrar pago o deja un saldo por cobrar.");
    // Si se pagaba el total, el monto se ajusta al saldo con el recargo nuevo.
    if (Math.abs(monto - saldoAntes) < 0.01) monto = saldoNuevo;
    if (monto > saldoNuevo + 0.999) aviso(ruta, "error", `Con ese recargo el saldo es de ${dinero(saldoNuevo)}; el pago no puede ser mayor.`);
    const { data: cambiada, error: errRecargo } = await supabase.from("cuotas").update({ recargo: nuevo, recargo_condonado: true }).eq("id", cuotaId).eq("condominio_id", condominioId).select("id");
    if (errRecargo || !cambiada?.length) aviso(ruta, "error", "No se pudo cambiar el recargo. No se registró el pago.");
    const detalle = nuevo < actual ? (nuevo <= minimo + 0.009 ? `Recargo condonado: ${dinero(actual - nuevo)}` : `Recargo reducido de ${dinero(actual)} a ${dinero(nuevo)}`) : actual > 0 ? `Recargo aumentado de ${dinero(actual)} a ${dinero(nuevo)}` : `Recargo agregado: ${dinero(nuevo)}`;
    nota = [nota, detalle].filter(Boolean).join(" · ");
  }
  if (delSaldo === "si") {
    // El pago sale del saldo a favor de la unidad: no entra dinero nuevo al banco
    const { data: aplicado, error: errSaldo } = await supabase.rpc("aplicar_saldo_favor_monto", { p_cuota: cuotaId, p_monto: monto, p_fecha: fecha });
    revalidatePath("/admin/cobranza");
    revalidatePath(ruta);
    if (errSaldo) aviso(ruta, "error", mensajeDe(errSaldo));
    aviso(ruta, "ok", `Se tomaron ${Number(aplicado).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} del saldo a favor de la unidad.`);
  }
  const { data, error } = await supabase.rpc("registrar_abono", {
    p_condonar_recargo: false,
    p_cuota: cuotaId,
    p_monto: monto,
    p_metodo: texto(formData, "metodo"),
    p_referencia: texto(formData, "referencia") || null,
    p_fecha: fecha,
    p_cuenta: texto(formData, "cuenta") || null,
    p_nota: nota || null,
  });
  revalidatePath("/admin/cobranza");
  revalidatePath(ruta);
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", `Pago registrado con folio ${data}.`);
}

/** Usa el saldo a favor de la unidad para pagar (total o parcialmente) esta cuota. */
export async function aplicarSaldoFavor(cuotaId: string) {
  const { supabase } = await contextoAdmin();
  const ruta = `/admin/cobranza/${cuotaId}`;
  const { data, error } = await supabase.rpc("aplicar_saldo_favor", { p_cuota: cuotaId });
  revalidatePath("/admin/cobranza");
  revalidatePath(ruta);
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", `Se aplicaron ${Number(data).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} de saldo a favor a esta cuota.`);
}

/** Pago anticipado: el depósito entra al banco como ingreso y queda como saldo a favor de la unidad para aplicarlo después a sus cuotas. */
/** Vuelve al estado de cuenta de la unidad si el formulario se envió desde ahí; si no, a Cobranza. */
function rutaUnidad(formData: FormData): string {
  const volver = texto(formData, "volver");
  return /^\/admin\/cobranza\/unidad\/[^/?#]+$/.test(volver) ? volver : "/admin/cobranza";
}

export async function registrarPagoAnticipado(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = rutaUnidad(formData);
  const unidad = texto(formData, "unidad");
  const monto = numero(formData, "monto");
  const fecha = texto(formData, "fecha");
  if (!unidad || !(monto > 0) || !fechaOk(fecha)) aviso(ruta, "error", "Revisa la unidad, el monto y la fecha.");
  const { error } = await supabase.rpc("registrar_pago_anticipado", {
    p_condominio: condominioId,
    p_unidad: unidad,
    p_monto: monto,
    p_fecha: fecha,
    p_cuenta: texto(formData, "cuenta") || null,
    p_nota: texto(formData, "nota") || null,
  });
  revalidatePath("/admin/cobranza");
  revalidatePath(ruta);
  revalidatePath("/admin/finanzas");
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", `Pago anticipado de ${monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} registrado como saldo a favor de la unidad ${unidad}.`);
}

/** Confirma el pago de la cuota (total o parcial): genera su recibo con folio pero NO cuenta como ingreso. */
export async function confirmarSinAbonar(cuotaId: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const ruta = `/admin/cobranza/${cuotaId}`;
  const monto = numero(formData, "monto");
  const { data, error } = await supabase.rpc("confirmar_cuota_sin_abonar", { p_cuota: cuotaId, p_monto: monto > 0 ? monto : null });
  revalidatePath("/admin/cobranza");
  revalidatePath(ruta);
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", `Pago confirmado con recibo ${data}, sin contarlo como ingreso.`);
}

/** Cobro de tags vehiculares o peatonales: una cuota por unidad (cantidad × precio), sin chocar con la cuota ordinaria del mes. */
export async function cobrarTags(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = rutaUnidad(formData);
  const clase = texto(formData, "clase") === "peatonal" ? "peatonal" : "vehicular";
  const precio = numero(formData, "precio");
  const cantidadBase = Math.max(1, Math.floor(numero(formData, "cantidad")) || 1);
  const vence = texto(formData, "vence");
  if (!(precio > 0) || !fechaOk(vence)) aviso(ruta, "error", "Escribe el precio de cada tag y la fecha de vencimiento.");
  // Una unidad por línea; opcionalmente «unidad, cantidad» para cambiar la cantidad de esa unidad
  const lineas = texto(formData, "unidades").split(/[\r\n;]+/).map((l) => l.trim()).filter(Boolean);
  if (!lineas.length) aviso(ruta, "error", "Escribe al menos una unidad (una por línea).");
  const pedidos = new Map<string, number>();
  const malas: string[] = [];
  for (const l of lineas) {
    const m = l.match(/^(\d{1,3})(?:\s*[,x×:]\s*(\d{1,2}))?$/i);
    if (!m) malas.push(l);
    else pedidos.set(m[1], (pedidos.get(m[1]) ?? 0) + (m[2] ? Number(m[2]) : cantidadBase));
  }
  if (malas.length) aviso(ruta, "error", `No entendí: ${malas.slice(0, 5).join(" | ")}. Escribe solo el número de casa, y si hace falta una coma y la cantidad (por ejemplo «12, 2»).`);
  const { data: validas } = await supabase.from("unidades").select("numero").eq("condominio_id", condominioId).in("numero", [...pedidos.keys()]);
  const existen = new Set((validas ?? []).map((u) => u.numero as string));
  const noExisten = [...pedidos.keys()].filter((u) => !existen.has(u));
  if (noExisten.length) aviso(ruta, "error", `No existen estas unidades: ${noExisten.join(", ")}. No se creó ningún cobro.`);
  const filas = [...pedidos.entries()].map(([unidad, cantidad]) => ({
    condominio_id: condominioId,
    unidad,
    concepto: `Tag ${clase}${cantidad > 1 ? ` (${cantidad})` : ""}`,
    monto: Math.round(precio * cantidad * 100) / 100,
    vence,
    periodo: `${vence.slice(0, 7)}-01`,
    tipo: "extraordinaria",
  }));
  const { error } = await supabase.from("cuotas").insert(filas);
  revalidatePath(ruta);
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin");
  if (error) aviso(ruta, "error", "No se pudieron crear los cobros de tags. Intenta de nuevo.");
  const total = filas.reduce((t, x) => t + x.monto, 0);
  aviso(ruta, "ok", `Se crearon ${filas.length} cobros de tag ${clase} por ${total.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}. ${ruta === "/admin/cobranza" ? "Búscalos en la tabla con el filtro «Con saldo»." : "Ya aparecen en el estado de cuenta."}`);
}

export async function editarCuota(cuotaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = `/admin/cobranza/${cuotaId}`;
  const { data: c } = await supabase.from("cuotas").select("monto_pagado, estado").eq("id", cuotaId).eq("condominio_id", condominioId).maybeSingle();
  if (!c || c.estado === "cancelada") aviso(ruta, "error", "La cuota no se puede editar.");
  const vence = texto(formData, "vence");
  const concepto = texto(formData, "concepto");
  const monto = numero(formData, "monto");
  if (!fechaOk(vence) || concepto.length < 3 || !(monto > 0)) aviso(ruta, "error", "Revisa el concepto, el monto y la fecha.");
  const cambios: Record<string, unknown> = { concepto, vence };
  // Con pagos registrados el monto ya no se modifica
  if (Number(c!.monto_pagado) === 0) cambios.monto = monto;
  await supabase.from("cuotas").update(cambios).eq("id", cuotaId).eq("condominio_id", condominioId);
  revalidatePath(ruta);
  revalidatePath("/admin/cobranza");
  aviso(ruta, "ok", Number(c!.monto_pagado) > 0 ? "Se actualizaron el concepto y el vencimiento (el monto no cambia porque ya tiene pagos)." : "Cuota actualizada.");
}

export async function cancelarCuota(cuotaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const ruta = `/admin/cobranza/${cuotaId}`;
  const motivo = texto(formData, "motivo");
  if (motivo.length < 3) aviso(ruta, "error", "Escribe el motivo de la cancelación.");
  const { data } = await supabase
    .from("cuotas")
    .update({ estado: "cancelada", cancelada_en: new Date().toISOString(), cancelada_motivo: motivo, cancelada_por: user.id })
    .eq("id", cuotaId)
    .eq("condominio_id", condominioId)
    .eq("monto_pagado", 0)
    .neq("estado", "cancelada")
    .select("id");
  revalidatePath(ruta);
  revalidatePath("/admin/cobranza");
  if (!data?.length) aviso(ruta, "error", "No se puede cancelar una cuota que ya tiene pagos.");
  aviso(ruta, "ok", "Cuota cancelada.");
}

/** Corre ahora lo mismo que la tarea diaria, con la configuración guardada. */
export async function ejecutarAutomatizacion() {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.rpc("ejecutar_automatizacion", { p_condominio: condominioId });
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin/cobranza/automatizada");
  if (error) aviso("/admin/cobranza/automatizada", "error", mensajeDe(error));
  aviso("/admin/cobranza/automatizada", "ok", "Automatización ejecutada. Revisa la bitácora.");
}

export async function aplicarRecargos() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data, error } = await supabase.rpc("aplicar_recargos", { p_condominio: condominioId });
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin/cobranza/automatizada");
  if (error) aviso("/admin/cobranza/automatizada", "error", mensajeDe(error));
  aviso("/admin/cobranza/automatizada", "ok", data ? `Recargos calculados en ${data} cuotas vencidas.` : "No hay recargos que aplicar (revisa que la regla no esté en «ninguno»).");
}

// ---------------- Gastos ----------------

export async function crearGasto(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const concepto = texto(formData, "concepto");
  const monto = numero(formData, "monto");
  const fecha = texto(formData, "fecha");
  if (concepto.length < 3 || !(monto > 0) || !fechaOk(fecha)) aviso("/admin/gastos", "error", "Revisa el concepto, el monto y la fecha.");
  const f = await fondoDe(supabase, condominioId, formData, "/admin/gastos");
  // Si no estaba la categoría, se crea aquí mismo (o se reutiliza una con el mismo nombre).
  let categoriaId = texto(formData, "categoria") || null;
  const nuevaNombre = texto(formData, "nueva_categoria");
  if (nuevaNombre) {
    const nuevaTipo = texto(formData, "nueva_tipo");
    if (nuevaNombre.length < 2 || !["fijo", "variable", "otro"].includes(nuevaTipo)) aviso("/admin/gastos", "error", "Revisa el nombre y el tipo de la categoría nueva.");
    const { data: existente } = await supabase.from("categorias_gasto").select("id, activa").eq("condominio_id", condominioId).ilike("nombre", nuevaNombre.replace(/[%_\\]/g, "\\$&")).maybeSingle();
    if (existente) {
      categoriaId = existente.id as string;
      if (!existente.activa) await supabase.from("categorias_gasto").update({ activa: true }).eq("id", categoriaId).eq("condominio_id", condominioId);
    } else {
      const { data: creada, error: errCat } = await supabase.from("categorias_gasto").insert({ condominio_id: condominioId, nombre: nuevaNombre, tipo: nuevaTipo, orden: 50 }).select("id").single();
      if (errCat || !creada) aviso("/admin/gastos", "error", "No se pudo crear la categoría nueva.");
      categoriaId = creada!.id as string;
    }
    revalidatePath("/admin/gastos/categorias");
  }
  const { error } = await supabase.from("gastos").insert({
    fondo: f.fondo,
    proyecto_id: f.proyecto_id,
    condominio_id: condominioId,
    solicitado_por: user.id,
    concepto,
    monto,
    fecha,
    categoria_id: categoriaId,
    proveedor: texto(formData, "proveedor") || null,
    referencia: texto(formData, "referencia") || null,
    cuenta_id: texto(formData, "cuenta") || null,
    comprobante: rutaValida(texto(formData, "comprobante"), condominioId),
  });
  revalidatePath("/admin/gastos");
  if (error) aviso("/admin/gastos", "error", "No se pudo registrar el gasto.");
  aviso("/admin/gastos", "ok", "Gasto enviado al Presidente para su aprobación.");
}

/** El Presidente aprueba el gasto y lo asigna a una categoría (gasto fijo o variable). */
export async function aprobarGasto(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoPresidente();
  const resuelto = { estado: "aprobado", resuelto_por: user.id, resuelto_en: new Date().toISOString() };
  // Un gasto dividido toma categoría y fondo de sus partidas; solo se aprueba.
  const { count: partidas } = await supabase.from("gasto_partidas").select("gasto_id", { count: "exact", head: true }).eq("gasto_id", id);
  let cambios: Record<string, unknown> = resuelto;
  if (!partidas) {
    const categoria = texto(formData, "categoria");
    if (!categoria) aviso("/admin/gastos", "error", "Elige la categoría (gasto fijo o variable) antes de aprobar.");
    const { data: cat } = await supabase.from("categorias_gasto").select("id").eq("id", categoria).eq("condominio_id", condominioId).maybeSingle();
    if (!cat) aviso("/admin/gastos", "error", "La categoría no es de este condominio.");
    const f = await fondoDe(supabase, condominioId, formData, "/admin/gastos");
    cambios = { ...resuelto, categoria_id: categoria, fondo: f.fondo, proyecto_id: f.proyecto_id };
  }
  const { data, error } = await supabase
    .from("gastos")
    .update(cambios)
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .select("id");
  revalidatePath("/admin/gastos");
  revalidatePath("/admin");
  if (error) aviso("/admin/gastos", "error", mensajeDe(error));
  if (!data?.length) aviso("/admin/gastos", "error", "El gasto ya estaba resuelto.");
  aviso("/admin/gastos", "ok", "Gasto aprobado. Márcalo como pagado cuando salga el dinero.");
}

/** El Presidente rechaza el gasto con su motivo; queda en el historial como rechazado y la administración lee por qué. */
export async function rechazarGasto(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoPresidente();
  const motivo = texto(formData, "motivo").slice(0, 300);
  if (motivo.length < 5) aviso("/admin/gastos", "error", "Escribe el motivo del rechazo para que la administración sepa qué corregir.");
  const { data, error } = await supabase
    .from("gastos")
    .update({ estado: "rechazado", resuelto_por: user.id, resuelto_en: new Date().toISOString(), motivo_rechazo: motivo })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .select("id");
  revalidatePath("/admin/gastos");
  revalidatePath("/admin");
  if (error) aviso("/admin/gastos", "error", mensajeDe(error));
  if (!data?.length) aviso("/admin/gastos", "error", "El gasto ya estaba resuelto.");
  aviso("/admin/gastos", "ok", "Gasto rechazado. La administración ya puede leer el motivo.");
}

export async function marcarGastoPagado(id: string, formData: FormData) {
  const { supabase } = await contextoPresidente();
  const fecha = texto(formData, "fecha");
  if (!fechaOk(fecha)) aviso("/admin/gastos", "error", "Fecha inválida.");
  const { error } = await supabase.rpc("gasto_marcar_pagado", { p_gasto: id, p_fecha: fecha, p_cuenta: texto(formData, "cuenta") || null });
  revalidatePath("/admin/gastos");
  if (error) aviso("/admin/gastos", "error", mensajeDe(error));
  aviso("/admin/gastos", "ok", "Gasto marcado como pagado.");
}

export async function crearCategoria(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nombre = texto(formData, "nombre");
  const tipo = texto(formData, "tipo");
  if (nombre.length < 2 || !["fijo", "variable", "otro"].includes(tipo)) aviso("/admin/gastos/categorias", "error", "Revisa el nombre y el tipo.");
  const { error } = await supabase.from("categorias_gasto").insert({ condominio_id: condominioId, nombre, tipo, orden: 50 });
  revalidatePath("/admin/gastos/categorias");
  if (error) aviso("/admin/gastos/categorias", "error", "No se pudo crear la categoría (¿ya existe?).");
  aviso("/admin/gastos/categorias", "ok", "Categoría creada.");
}

/**
 * Agrega una categoría desde Presupuesto → Capturar con su presupuesto mensual del año.
 * Si ya existe una con el mismo nombre (aunque esté desactivada), la activa con el tipo elegido y le pone ese presupuesto.
 */
export async function crearCategoriaPresupuesto(anio: number, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = `/admin/presupuesto?vista=captura&anio=${anio}`;
  const nombre = texto(formData, "nombre");
  const tipo = texto(formData, "tipo");
  const monto = Math.max(0, numero(formData, "monto") || 0);
  if (nombre.length < 2 || !["fijo", "variable", "otro"].includes(tipo)) aviso(ruta, "error", "Revisa el nombre y el tipo.");
  const { data: existente } = await supabase.from("categorias_gasto").select("id").eq("condominio_id", condominioId).ilike("nombre", nombre).maybeSingle();
  let id = existente?.id as string | undefined;
  if (id) {
    // Respeta el tipo elegido (fijo, variable u otro) aunque la categoría ya existiera con otro.
    await supabase.from("categorias_gasto").update({ activa: true, tipo }).eq("id", id).eq("condominio_id", condominioId);
  } else {
    const { data, error } = await supabase.from("categorias_gasto").insert({ condominio_id: condominioId, nombre, tipo, orden: 50 }).select("id").single();
    if (error || !data) aviso(ruta, "error", "No se pudo crear la categoría.");
    id = data!.id;
  }
  const { error } = await supabase.from("presupuestos").upsert({ condominio_id: condominioId, anio, categoria_id: id, monto_mensual: monto }, { onConflict: "condominio_id,anio,categoria_id" });
  revalidatePath("/admin/presupuesto");
  revalidatePath("/admin/gastos/categorias");
  revalidatePath("/admin/finanzas");
  revalidatePath("/contador/finanzas");
  if (error) aviso(ruta, "error", "La categoría quedó creada, pero no se pudo guardar su presupuesto.");
  aviso(ruta, "ok", existente ? `«${nombre}» ya existía: quedó activa como gasto ${tipo === "otro" ? "de otros egresos" : tipo} con ${monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} al mes.` : `Categoría «${nombre}» agregada al presupuesto ${anio}.`);
}

/** Quita una categoría del presupuesto de un año. La categoría y sus gastos siguen en Gastos. */
export async function quitarDelPresupuesto(anio: number, categoriaId: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = `/admin/presupuesto?vista=captura&anio=${anio}`;
  const { data, error } = await supabase
    .from("presupuestos")
    .delete()
    .eq("condominio_id", condominioId)
    .eq("anio", anio)
    .eq("categoria_id", categoriaId)
    .select("categorias_gasto(nombre)");
  revalidatePath("/admin/presupuesto");
  revalidatePath("/admin/finanzas");
  revalidatePath("/contador/finanzas");
  if (error) aviso(ruta, "error", "No se pudo quitar la categoría del presupuesto.");
  const nombre = (data?.[0] as { categorias_gasto?: { nombre?: string } | null } | undefined)?.categorias_gasto?.nombre;
  aviso(ruta, "ok", nombre ? `«${nombre}» se quitó del presupuesto ${anio}.` : "La categoría se quitó del presupuesto.");
}

export async function alternarCategoria(id: string, activa: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("categorias_gasto").update({ activa }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath("/admin/gastos/categorias");
}

/**
 * Elimina una categoría que no tiene ningún gasto registrado (ni partidas ni gastos programados).
 * Una con movimientos solo se desactiva, para no perder la clasificación de los reportes.
 */
export async function eliminarCategoria(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const anio = texto(formData, "anio");
  const ruta = /^\d{4}$/.test(anio) ? `/admin/gastos/categorias?anio=${anio}` : "/admin/gastos/categorias";
  const [{ count: gastos }, { count: partidas }, { count: programados }] = await Promise.all([
    supabase.from("gastos").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("categoria_id", id),
    supabase.from("gasto_partidas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("categoria_id", id),
    supabase.from("gastos_programados").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("categoria_id", id),
  ]);
  if ((gastos ?? 0) + (partidas ?? 0) > 0) aviso(ruta, "error", "La categoría tiene gastos registrados; desactívala en lugar de eliminarla.");
  if ((programados ?? 0) > 0) aviso(ruta, "error", "La categoría se usa en el programa de gastos; cámbiala ahí antes de eliminarla.");
  const { data, error } = await supabase.from("categorias_gasto").delete().eq("id", id).eq("condominio_id", condominioId).select("nombre");
  revalidatePath("/admin/gastos/categorias");
  revalidatePath("/admin/gastos");
  if (error || !data?.length) aviso(ruta, "error", "No se pudo eliminar la categoría.");
  aviso(ruta, "ok", `Categoría «${data![0].nombre}» eliminada.`);
}

export async function guardarPresupuesto(anio: number, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data: cats } = await supabase.from("categorias_gasto").select("id").eq("condominio_id", condominioId);
  // Solo las categorías que vienen en el formulario (las activas): las demás conservan su presupuesto.
  const filas = (cats ?? []).filter((c) => formData.has(`cat_${c.id}`)).map((c) => ({
    condominio_id: condominioId,
    anio,
    categoria_id: c.id,
    monto_mensual: Math.max(0, numero(formData, `cat_${c.id}`) || 0),
  }));
  const { error } = await supabase.from("presupuestos").upsert(filas, { onConflict: "condominio_id,anio,categoria_id" });
  // El mismo presupuesto se ve en Finanzas → Presupuesto (administración, contador y comité).
  revalidatePath("/admin/presupuesto");
  revalidatePath("/admin/finanzas");
  revalidatePath("/contador/finanzas");
  revalidatePath("/residente/comite");
  if (error) aviso(`/admin/presupuesto?vista=captura&anio=${anio}`, "error", "No se pudo guardar el presupuesto.");
  aviso(`/admin/presupuesto?vista=captura&anio=${anio}`, "ok", "Presupuesto guardado.");
}

// ---------------- Importar gastos desde Excel o CSV ----------------

/**
 * Importa gastos históricos con las columnas: Fecha, Concepto, Categoría (GASTOS FIJOS / VARIABLES),
 * Sub-categoría y Monto. Con «solo validar» no guarda nada. Los gastos entran como aprobados y pagados,
 * por eso solo la hace el Presidente.
 */
export async function importarGastos(formData: FormData) {
  const { supabase, user, condominioId } = await contextoPresidente();
  const archivo = formData.get("archivo");
  const soloValidar = formData.get("solo_validar") === "on";
  if (!(archivo instanceof File) || archivo.size === 0) aviso("/admin/gastos", "error", "Elige un archivo .xlsx o .csv.");
  if ((archivo as File).size > 4 * 1024 * 1024) aviso("/admin/gastos", "error", "El archivo supera los 4 MB.");

  const f = archivo as File;
  const lectura = await leerGastos(Buffer.from(await f.arrayBuffer()), f.name);
  if (lectura.error) aviso("/admin/gastos", "error", lectura.error);
  const filas = lectura.filas;
  const problemas = lectura.problemas.slice(0, 8).map((n) => `fila ${n}`);
  if (!filas.length) aviso("/admin/gastos", "error", "No se encontró ningún gasto válido en el archivo.");

  if (soloValidar) {
    const subs = new Set(filas.map((x) => x.sub));
    const total = filas.reduce((s, x) => s + x.monto, 0);
    aviso(
      "/admin/gastos",
      "ok",
      `Validación: ${filas.length} gastos por $${total.toLocaleString("es-MX", { minimumFractionDigits: 2 })}, ${subs.size} categorías${problemas.length ? `; se omitirían filas con datos incompletos (${problemas.join(", ")})` : ""}. Desmarca «Solo validar» para importar.`,
    );
  }

  // Categorías: se usan las existentes y se crean las que falten
  const { data: existentes } = await supabase.from("categorias_gasto").select("id, nombre").eq("condominio_id", condominioId);
  const idPorNombre = new Map((existentes ?? []).map((c) => [sinAcentos(c.nombre), c.id]));
  const nuevas = new Map<string, string>();
  filas.forEach((x) => {
    if (!idPorNombre.has(sinAcentos(x.sub))) nuevas.set(x.sub, x.tipo);
  });
  if (nuevas.size) {
    const { data: creadas } = await supabase
      .from("categorias_gasto")
      .insert([...nuevas.entries()].map(([nombre, tipo]) => ({ condominio_id: condominioId, nombre, tipo, orden: 60 })))
      .select("id, nombre");
    (creadas ?? []).forEach((c) => idPorNombre.set(sinAcentos(c.nombre), c.id));
  }

  // Se omiten los que ya existen (misma fecha, concepto y monto) para poder reimportar sin duplicar
  const { data: previos } = await supabase.from("gastos").select("fecha, concepto, monto").eq("condominio_id", condominioId);
  const llave = (fecha: string, concepto: string, monto: number) => `${fecha}|${sinAcentos(concepto)}|${Number(monto).toFixed(2)}`;
  const yaEstan = new Set((previos ?? []).map((p) => llave(p.fecha, p.concepto, Number(p.monto))));
  const aInsertar = filas.filter((x) => !yaEstan.has(llave(x.fecha, x.concepto, x.monto)));

  for (let i = 0; i < aInsertar.length; i += 200) {
    const { error } = await supabase.from("gastos").insert(
      aInsertar.slice(i, i + 200).map((x) => ({
        condominio_id: condominioId,
        solicitado_por: user.id,
        concepto: x.concepto,
        monto: x.monto,
        fecha: x.fecha,
        categoria_id: idPorNombre.get(sinAcentos(x.sub)) ?? null,
        estado: "aprobado",
        origen: "importacion",
        resuelto_por: user.id,
        resuelto_en: new Date().toISOString(),
        pagado_en: x.fecha,
      })),
    );
    if (error) aviso("/admin/gastos", "error", `La importación se detuvo en el registro ${i + 1}. Se importaron ${i} gastos.`);
  }
  revalidatePath("/admin/gastos");
  aviso(
    "/admin/gastos",
    "ok",
    `Se importaron ${aInsertar.length} gastos${filas.length - aInsertar.length ? ` (${filas.length - aInsertar.length} ya existían)` : ""}${nuevas.size ? `; se crearon ${nuevas.size} categorías nuevas` : ""}${problemas.length ? `; se omitieron filas incompletas (${problemas.join(", ")})` : ""}.`,
  );
}

/** Adjunta (o cambia) la foto o el PDF del comprobante de un gasto ya registrado. `volver` conserva los filtros de la lista. */
export async function adjuntarComprobante(gastoId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const volver = texto(formData, "volver");
  const ruta = /^\/admin\/gastos(\?[\w=&%.-]*)?$/.test(volver) ? volver : "/admin/gastos";
  const archivo = rutaValida(texto(formData, "comprobante"), condominioId);
  if (!archivo) aviso(ruta, "error", "Elige la foto o el PDF del comprobante y espera a que termine de subir.");
  const { error } = await supabase.rpc("adjuntar_comprobante_gasto", { p_gasto: gastoId, p_ruta: archivo });
  revalidatePath("/admin/gastos");
  revalidatePath("/contador/gastos");
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", "Comprobante adjuntado.");
}

// ---------------- Programa de gastos mensuales ----------------

const RUTA_PROGRAMA = "/admin/gastos/programa";
const mesOk = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

/** Agrega al programa un gasto que se repite cada mes (luz, agua, nómina…). */
export async function programarGasto(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const mes = texto(formData, "mes");
  const ruta = mesOk(mes) ? `${RUTA_PROGRAMA}?mes=${mes}` : RUTA_PROGRAMA;
  const concepto = texto(formData, "concepto");
  const monto = numero(formData, "monto");
  const dia = Math.trunc(numero(formData, "dia"));
  if (concepto.length < 3 || concepto.length > 160 || !(monto > 0) || !(dia >= 1 && dia <= 31)) aviso(ruta, "error", "Revisa el concepto, el monto y el día del mes (1 a 31).");
  const cada = Math.trunc(numero(formData, "cada_meses")) || 1;
  const inicio = texto(formData, "mes_inicio");
  if (!frecuenciaValida(cada)) aviso(ruta, "error", "Elige cada cuánto se paga.");
  if (!mesOk(inicio)) aviso(ruta, "error", "Elige el primer mes en que se paga.");
  // El proveedor se elige del catálogo: debe estar dado de alta y autorizado en este condominio.
  const { data: prov } = await supabase
    .from("proveedores_autorizados")
    .select("id, nombre, empresa")
    .eq("id", texto(formData, "proveedor_id") || "00000000-0000-0000-0000-000000000000")
    .eq("condominio_id", condominioId)
    .eq("estado", "autorizado")
    .maybeSingle();
  if (!prov) aviso(ruta, "error", "Elige un proveedor de los dados de alta. Si no aparece, regístralo primero en Proveedores.");
  const { error } = await supabase.from("gastos_programados").insert({
    condominio_id: condominioId,
    concepto,
    monto,
    dia,
    cada_meses: cada,
    mes_inicio: `${inicio}-01`,
    categoria_id: texto(formData, "categoria") || null,
    cuenta_id: texto(formData, "cuenta") || null,
    proveedor_id: prov!.id,
    proveedor: prov!.empresa || prov!.nombre,
  });
  revalidatePath(RUTA_PROGRAMA);
  if (error) aviso(ruta, "error", "No se pudo programar el gasto.");
  aviso(ruta, "ok", cada === 1 ? "Gasto programado: aparecerá cada mes en el calendario." : `Gasto programado (${FRECUENCIAS[cada].toLowerCase()}): aparecerá en el calendario en los meses que toca pagarlo.`);
}

/** Cambia cada cuánto se paga un gasto del programa y el mes desde el que se cuenta. */
export async function cambiarFrecuencia(id: string, mes: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = mesOk(mes) ? `${RUTA_PROGRAMA}?mes=${mes}` : RUTA_PROGRAMA;
  const cada = Math.trunc(numero(formData, "cada_meses")) || 1;
  const inicio = texto(formData, "mes_inicio");
  if (!frecuenciaValida(cada)) aviso(ruta, "error", "Elige cada cuánto se paga.");
  if (!mesOk(inicio)) aviso(ruta, "error", "Elige un mes en que toque pagarlo.");
  const { data, error } = await supabase
    .from("gastos_programados")
    .update({ cada_meses: cada, mes_inicio: `${inicio}-01` })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("activo", true)
    .select("id");
  revalidatePath(RUTA_PROGRAMA);
  if (error || !data?.length) aviso(ruta, "error", "No se pudo cambiar la frecuencia.");
  aviso(ruta, "ok", `Frecuencia guardada: ${FRECUENCIAS[cada].toLowerCase()}.`);
}

/** Quita un gasto del programa. Los gastos ya registrados se conservan. */
export async function quitarProgramado(id: string, mes: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const ruta = mesOk(mes) ? `${RUTA_PROGRAMA}?mes=${mes}` : RUTA_PROGRAMA;
  const { error } = await supabase.from("gastos_programados").update({ activo: false }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA_PROGRAMA);
  if (error) aviso(ruta, "error", "No se pudo quitar del programa.");
  aviso(ruta, "ok", "Quitado del programa. Los gastos ya registrados se conservan.");
}

/** Registra el gasto programado de un mes: queda pendiente y se solicita la aprobación al Presidente. */
export async function registrarProgramado(id: string, mes: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  if (!mesOk(mes)) aviso(RUTA_PROGRAMA, "error", "Mes inválido.");
  const ruta = `${RUTA_PROGRAMA}?mes=${mes}`;
  const { data: p } = await supabase
    .from("gastos_programados")
    .select("concepto, dia, categoria_id, cuenta_id, proveedor, cada_meses, mes_inicio")
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("activo", true)
    .maybeSingle();
  if (!p) aviso(ruta, "error", "Ese gasto ya no está en el programa.");
  if (!tocaEnMes(p!.cada_meses, p!.mes_inicio, mes)) aviso(ruta, "error", "Este gasto no toca pagarse en este mes.");
  const monto = numero(formData, "monto");
  if (!(monto > 0)) aviso(ruta, "error", "Escribe el monto de este mes.");
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const fecha = `${mes}-${String(Math.min(p!.dia, ultimo)).padStart(2, "0")}`;
  const { error } = await supabase.from("gastos").insert({
    condominio_id: condominioId,
    solicitado_por: user.id,
    concepto: p!.concepto,
    monto,
    fecha,
    categoria_id: p!.categoria_id,
    cuenta_id: p!.cuenta_id,
    proveedor: p!.proveedor,
    referencia: texto(formData, "referencia") || null,
    comprobante: rutaValida(texto(formData, "comprobante"), condominioId),
    programado_id: id,
  });
  revalidatePath(RUTA_PROGRAMA);
  revalidatePath("/admin/gastos");
  if (error) aviso(ruta, "error", error.code === "23505" ? "Este gasto ya se registró en este mes." : mensajeDe(error));
  aviso(ruta, "ok", "Gasto registrado y enviado al Presidente para su aprobación.");
}

const IVA = 0.16;
const centavos = (n: number) => Math.round(n * 100) / 100;

/**
 * Divide un gasto (una factura) en partidas, cada una con su monto, categoría y fondo o proyecto.
 * Las partidas deben sumar el total del gasto. Sin partidas, se quita la división.
 */
export async function dividirGasto(gastoId: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const ruta = `/admin/gastos/${gastoId}/dividir`;
  const filas = Math.min(20, Math.max(0, Number(formData.get("filas")) | 0));
  const partidas: { concepto: string; monto: number; categoria_id: string | null; fondo: string | null; proyecto_id: string | null }[] = [];
  const conIva: number[] = [];
  for (let i = 0; i < filas; i++) {
    const montoTxt = texto(formData, `monto_${i}`);
    if (!montoTxt) continue;
    let monto = numero(formData, `monto_${i}`);
    if (!(monto > 0)) aviso(ruta, "error", `Revisa el monto de la partida ${i + 1}.`);
    // «+ IVA»: el monto capturado es el subtotal de la factura; la partida guarda el importe con IVA.
    if (formData.get(`iva_${i}`)) {
      monto = centavos(monto * (1 + IVA));
      conIva.push(partidas.length);
    }
    const f = leerFondo(texto(formData, `fondo_${i}`));
    partidas.push({ concepto: texto(formData, `concepto_${i}`).slice(0, 120), monto, categoria_id: texto(formData, `categoria_${i}`) || null, fondo: f.fondo, proyecto_id: f.proyecto_id });
  }
  if (partidas.length === 1) aviso(ruta, "error", "Para dividir el gasto captura al menos dos partidas, o quita la división.");
  // La factura calcula el IVA sobre el subtotal completo; al calcularlo renglón por renglón puede diferir por centavos.
  // Ese redondeo se ajusta en la partida con IVA más grande.
  if (conIva.length) {
    const { data: g } = await supabase.from("gastos").select("monto").eq("id", gastoId).maybeSingle();
    const dif = centavos(Number(g?.monto ?? 0) - partidas.reduce((s, p) => s + p.monto, 0));
    if (dif !== 0 && Math.abs(dif) <= 0.01 * conIva.length) {
      const mayor = conIva.reduce((a, b) => (partidas[b].monto > partidas[a].monto ? b : a));
      partidas[mayor].monto = centavos(partidas[mayor].monto + dif);
    }
  }
  const { error } = await supabase.rpc("guardar_partidas_gasto", { p_gasto: gastoId, p_partidas: partidas });
  revalidatePath("/admin/gastos");
  revalidatePath(ruta);
  if (error) aviso(ruta, "error", mensajeDe(error));
  aviso(ruta, "ok", partidas.length ? `Gasto dividido en ${partidas.length} partidas.` : "Se quitó la división; el gasto vuelve a contar completo en un solo fondo.");
}

/** Ruta de regreso a la lista de gastos conservando filtros, orden y página. */
const rutaGastos = (formData: FormData) => {
  const volver = texto(formData, "volver");
  return /^\/admin\/gastos(\?[\w=&%.-]*)?$/.test(volver) ? volver : "/admin/gastos";
};

/**
 * Modifica un gasto mientras no se haya pagado: uno pendiente lo cambia cualquier administrador; uno aprobado, solo el Presidente.
 * Si el gasto está dividido en partidas, el monto se cambia desde sus partidas.
 */
export async function modificarGasto(id: string, formData: FormData) {
  const { supabase, condominioId, presidente } = await contextoAdmin();
  const ruta = rutaGastos(formData);
  const { data: g } = await supabase.from("gastos").select("estado, pagado_en, monto, gasto_partidas(id)").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!g) aviso(ruta, "error", "No se encontró el gasto.");
  const gasto = g as { estado: string; pagado_en: string | null; monto: number; gasto_partidas: { id: string }[] };
  if (gasto.pagado_en) aviso(ruta, "error", "El gasto ya se pagó; no se puede modificar.");
  if (gasto.estado === "rechazado") aviso(ruta, "error", "El gasto está cancelado.");
  if (gasto.estado === "aprobado" && !presidente) aviso(ruta, "error", "Un gasto aprobado solo lo modifica el Presidente.");
  const concepto = texto(formData, "concepto");
  const fecha = texto(formData, "fecha");
  const monto = gasto.gasto_partidas.length ? Number(gasto.monto) : numero(formData, "monto");
  if (!concepto || !fechaOk(fecha) || !(monto > 0)) aviso(ruta, "error", "Revisa el concepto, la fecha y el monto.");
  const { data, error } = await supabase
    .from("gastos")
    .update({ concepto, fecha, monto, proveedor: texto(formData, "proveedor") || null, referencia: texto(formData, "referencia") || null })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", gasto.estado)
    .is("pagado_en", null)
    .select("id");
  revalidatePath("/admin/gastos");
  revalidatePath("/admin/finanzas");
  if (error) aviso(ruta, "error", mensajeDe(error));
  if (!data?.length) aviso(ruta, "error", "El gasto cambió mientras lo editabas. Revisa y vuelve a intentar.");
  aviso(ruta, "ok", `Gasto «${concepto}» modificado.`);
}

/** Cancela un gasto aprobado que todavía no se paga (solo el Presidente). Deja de contar en los reportes. */
export async function cancelarGasto(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoPresidente();
  const ruta = rutaGastos(formData);
  const { data, error } = await supabase
    .from("gastos")
    .update({ estado: "rechazado", resuelto_por: user.id, resuelto_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "aprobado")
    .is("pagado_en", null)
    .select("id");
  revalidatePath("/admin/gastos");
  revalidatePath("/admin/finanzas");
  revalidatePath("/admin");
  if (error) aviso(ruta, "error", mensajeDe(error));
  if (!data?.length) aviso(ruta, "error", "El gasto ya se pagó o ya estaba cancelado.");
  aviso(ruta, "ok", "Gasto cancelado; ya no cuenta en los reportes.");
}
