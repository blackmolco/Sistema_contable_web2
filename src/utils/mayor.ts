/** Cálculo del Libro Mayor: lo usan la pantalla y las descargas. */
import { AsientoContable, Cuenta } from '../types';

export interface MovimientoMayor {
  fecha: string;
  numeroAsiento: number;
  glosa: string;
  debe: number;
  haber: number;
  saldo: number;
}

export function cuentasConMovimientos(asientos: AsientoContable[]) {
  const mapa = new Map<string, string>();
  asientos.forEach((a) => a.detalles.forEach((d) => { if (!mapa.has(d.cuentaCodigo)) mapa.set(d.cuentaCodigo, d.cuentaNombre); }));
  return [...mapa].map(([codigo, nombre]) => ({ codigo, nombre })).sort((a, b) => a.codigo.localeCompare(b.codigo));
}

/**
 * Movimientos de una cuenta entre dos fechas ("" = sin límite). Ingresos y
 * gastos no arrastran saldo anterior: parten de cero en cada período.
 */
export function mayorDeCuenta(asientos: AsientoContable[], cuentas: Cuenta[], codigo: string, desde: string, hasta: string) {
  const tipo = cuentas.find((c) => c.codigo === codigo)?.tipo;
  const arrastra = tipo !== 'ingreso' && tipo !== 'gasto';
  let saldoAnterior = 0;
  const enRango: AsientoContable[] = [];
  for (const asiento of asientos) {
    const fecha = asiento.fecha.slice(0, 10);
    if (desde && fecha < desde) {
      if (arrastra) asiento.detalles.forEach((d) => { if (d.cuentaCodigo === codigo) saldoAnterior += d.debe - d.haber; });
    } else if (!hasta || fecha <= hasta) enRango.push(asiento);
  }
  let saldo = saldoAnterior;
  const movimientos: MovimientoMayor[] = [];
  enRango
    .sort((a, b) => a.fecha.slice(0, 10).localeCompare(b.fecha.slice(0, 10)) || a.numero - b.numero)
    .forEach((asiento) => asiento.detalles.forEach((d) => {
      if (d.cuentaCodigo !== codigo) return;
      saldo += d.debe - d.haber;
      movimientos.push({ fecha: asiento.fecha, numeroAsiento: asiento.numero, glosa: asiento.glosa, debe: d.debe, haber: d.haber, saldo });
    }));
  return { saldoAnterior, movimientos };
}
