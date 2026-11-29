import { Cuenta } from '../types';

/** Cuentas de movimiento de caja y banco, según el nombre en el plan de la empresa. */
export function cuentasDeEfectivo(cuentas: Cuenta[]): Cuenta[] {
  return cuentas
    .filter((c) => c.tipo === 'activo' && c.permiteMovimiento && /\b(banco|caja)\b/i.test(c.nombre))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
}
