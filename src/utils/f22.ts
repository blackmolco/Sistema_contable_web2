// Cifras del ano comercial que el asistente F22 toma de la contabilidad.
import { AsientoContable, Cuenta, Honorario } from '../types';
import { anioMesDe } from './periodo';

export function resumenAnual(asientos: AsientoContable[], cuentas: Cuenta[], honorarios: Honorario[], anio: number) {
  const tipos = new Map(cuentas.map((c) => [c.id, c.tipo]));
  let ingresos = 0;
  let gastos = 0;
  asientos.filter((a) => anioMesDe(a.fecha)?.anio === anio).forEach((a) => a.detalles.forEach((d) => {
    const tipo = tipos.get(d.cuentaId);
    if (tipo === 'ingreso') ingresos += d.haber - d.debe;
    else if (tipo === 'gasto') gastos += d.debe - d.haber;
  }));
  // Un honorario con comprobante ya esta dentro de los gastos: sumarlo aparte lo contaria dos veces.
  const sinComprobante = honorarios
    .filter((h) => !h.asientoId && String(h.estado) !== 'anulado' && Number(String(h.periodo ?? '').slice(0, 4)) === anio)
    .reduce((suma, h) => suma + (h.montoBruto ?? 0), 0);
  return { ingresos: Math.max(0, ingresos), gastos: Math.max(0, gastos), honorarios: sinComprobante };
}
