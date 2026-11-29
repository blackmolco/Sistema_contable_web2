import { describe, expect, it } from 'vitest';
import { resumenAnual } from './f22';
import { AsientoContable, Cuenta, Honorario } from '../types';

const cuentas = [{ id: 'v', tipo: 'ingreso' }, { id: 'g', tipo: 'gasto' }, { id: 'b', tipo: 'activo' }] as unknown as Cuenta[];
const asiento = (fecha: string, cuentaId: string, debe: number, haber: number) =>
  ({ fecha, detalles: [{ cuentaId, debe, haber }, { cuentaId: 'b', debe: haber, haber: debe }] }) as unknown as AsientoContable;
const honorario = (periodo: string, montoBruto: number, extra: Partial<Honorario> = {}) => ({ periodo, montoBruto, estado: 'pendiente', ...extra }) as Honorario;

describe('resumen anual del F22', () => {
  const asientos = [asiento('2025-01-01', 'v', 0, 1000), asiento('2025-12-31', 'g', 300, 0), asiento('2026-01-01', 'v', 0, 9999)];

  it('toma ingresos y gastos del ano pedido, incluido el 1 de enero', () => {
    expect(resumenAnual(asientos, cuentas, [], 2025)).toEqual({ ingresos: 1000, gastos: 300, honorarios: 0 });
  });

  it('no cuenta dos veces los honorarios que ya tienen comprobante', () => {
    const honorarios = [honorario('2025-03', 50), honorario('2025-04', 70, { asientoId: 'a1' }), honorario('2025-05', 90, { estado: 'anulado' as Honorario['estado'] }), honorario('2024-03', 11)];
    expect(resumenAnual(asientos, cuentas, honorarios, 2025).honorarios).toBe(50);
  });
});
