import { describe, expect, it } from 'vitest';
import { documentoDelMes, etiquetasDeSueldo, saldosPorDocumento,trabajadoresAuxiliares } from './auxiliarTrabajador';
import { AsientoContable, Cuenta } from '../types';

const cuentas = [
  { id: 'porPagar', naturaleza: 'acreedora', tipoAuxiliar: 'trabajador' },
  { id: 'anticipos', naturaleza: 'deudora', tipoAuxiliar: 'trabajador' },
  { id: 'proveedores', naturaleza: 'acreedora', tipoAuxiliar: 'proveedor' },
] as unknown as Cuenta[];

const linea = (cuentaId: string, debe: number, haber: number, documentoId?: string, rutAuxiliar = '11111111-1') =>
  ({ cuentaId, debe, haber, documentoId, rutAuxiliar, nombreAuxiliar: 'Trabajador  de Prueba ' });

const asiento = (glosa: string, detalles: unknown[], estado = 'contabilizado') =>
  ({ glosa, estado, detalles }) as unknown as AsientoContable;

const mayo = 'Centralización Remuneraciones 2026-05';

describe('auxiliar trabajador', () => {
  it('el sueldo queda pendiente y se salda con el pago', () => {
    const central = asiento(mayo, [linea('porPagar', 0, 600, 'liq-pagar')]);
    expect(saldosPorDocumento([central], cuentas).get('11111111-1|liq-pagar')).toBe(600);
    const pago = asiento('Pago sueldo', [linea('porPagar', 600, 0, 'liq-pagar')]);
    expect(saldosPorDocumento([central, pago], cuentas).get('11111111-1|liq-pagar')).toBe(0);
  });

  it('no suma la centralizacion anulada', () => {
    const anulado = asiento(mayo, [linea('porPagar', 0, 500, 'liq-pagar')], 'anulado');
    const nuevo = asiento(mayo, [linea('porPagar', 0, 600, 'liq-pagar')]);
    expect(saldosPorDocumento([anulado, nuevo], cuentas).get('11111111-1|liq-pagar')).toBe(600);
  });

  it('filtra por la cuenta elegida', () => {
    const central = asiento(mayo, [linea('porPagar', 0, 600, 'liq-pagar'), linea('anticipos', 0, 40, 'liq-deudor')]);
    expect([...saldosPorDocumento([central], cuentas, 'porPagar').keys()]).toEqual(['11111111-1|liq-pagar']);
    expect(saldosPorDocumento([central], cuentas, 'anticipos').get('11111111-1|liq-deudor')).toBe(-40);
  });

  it('lista cada trabajador una vez, sin proveedores, y suma la nomina', () => {
    const asientos = [asiento(mayo, [
      linea('porPagar', 0, 600, 'liq-pagar'),
      linea('porPagar', 0, 1, 'otra-pagar'),
      linea('proveedores', 0, 9, 'doc', '99999999-9'),
    ])];
    expect(trabajadoresAuxiliares(asientos, cuentas, [
      { rut: '11.111.111-1', nombre: 'Repetido' },
      { rut: '22222222-2', nombre: 'Otro Trabajador' },
    ])).toEqual([
      { rut: '22222222-2', nombre: 'Otro Trabajador' },
      { rut: '11111111-1', nombre: 'Trabajador de Prueba' },
    ]);
  });

  it('propone el documento del mes del comprobante, no otro', () => {
    const documentos = [{ label: 'Sueldo líquido 2026-05' }, { label: 'Sueldo líquido 2026-06' }];
    expect(documentoDelMes(documentos, '2026-06-01')).toBe(documentos[1]);
    expect(documentoDelMes(documentos, '2026-05-31')).toBe(documentos[0]);
    expect(documentoDelMes(documentos, '2026-11-28')).toBeUndefined();
    expect(documentoDelMes(documentos, '')).toBeUndefined();
  });

  it('nombra los documentos de sueldo por periodo', () => {
    const etiquetas = etiquetasDeSueldo([asiento(mayo, [linea('porPagar', 0, 600, 'liq-pagar'), linea('anticipos', 0, 40, 'liq-deudor')])]);
    expect(etiquetas.get('liq-pagar')).toBe('Sueldo líquido 2026-05');
    expect(etiquetas.get('liq-deudor')).toBe('Anticipos/Préstamos 2026-05');
  });
});
