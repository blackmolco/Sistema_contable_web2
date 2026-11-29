import { AsientoContable } from '../types';

/**
 * El comprobante que respalda un documento, si sigue vigente. Si el documento
 * apunta a uno que no está cargado en pantalla se trata como vigente: ante la
 * duda no se borra.
 */
export function comprobanteVigente(
  asientoId: string | undefined,
  asientos: AsientoContable[],
): { id: string; numero?: number } | null {
  if (!asientoId) return null;
  const asiento = asientos.find((a) => a.id === asientoId);
  if (!asiento) return { id: asientoId };
  return asiento.estado === 'anulado' ? null : { id: asiento.id, numero: asiento.numero };
}
