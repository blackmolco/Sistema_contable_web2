// Que comprobantes entran en los libros e informes.
import { AsientoContable } from '../types';

/** Solo lo contabilizado y, si se pide un borrador, tambien los pendientes. Lo anulado nunca. */
export function asientosParaInforme(asientos: AsientoContable[], incluirPendientes: boolean): AsientoContable[] {
  return asientos.filter((a) => a.estado === 'contabilizado' || (incluirPendientes && a.estado === 'pendiente'));
}

/** Cuantos pendientes hay en el tramo. Fechas AAAA-MM-DD, comparadas como texto. */
export function pendientesEntre(asientos: AsientoContable[], desde = '', hasta = ''): number {
  return asientos.filter((a) => {
    const fecha = String(a.fecha).slice(0, 10);
    return a.estado === 'pendiente' && (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
  }).length;
}

/**
 * Contabiliza de a uno y en orden. Si uno falla se sigue con el resto y se
 * informa cual quedo pendiente.
 */
export async function contabilizarEnLote(
  asientos: AsientoContable[],
  guardar: (id: string) => Promise<void>,
): Promise<{ hechos: number; fallidos: { numero: number; motivo: string }[] }> {
  let hechos = 0;
  const fallidos: { numero: number; motivo: string }[] = [];
  for (const asiento of asientos) {
    try {
      await guardar(asiento.id);
      hechos += 1;
    } catch (e) {
      fallidos.push({ numero: asiento.numero, motivo: e instanceof Error ? e.message : 'Error inesperado' });
    }
  }
  return { hechos, fallidos };
}
