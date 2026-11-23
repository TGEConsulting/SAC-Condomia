/** Cuenta que aparece seleccionada por defecto al registrar ingresos y gastos (Bancomer / BBVA). */
export function cuentaPorDefecto(cuentas: { id: string; nombre: string }[]): string {
  return cuentas.find((c) => /bancomer|bbva/i.test(c.nombre))?.id ?? "";
}

/** Cuentas que no se pueden elegir al registrar movimientos nuevos (Scotiabank). */
export const cuentaDeshabilitada = (nombre: string) => /scotiabank/i.test(nombre);
