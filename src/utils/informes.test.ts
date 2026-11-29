import { describe, expect, it } from 'vitest';
import { asientosParaInforme, contabilizarEnLote, pendientesEntre } from './informes';
import { AsientoContable } from '../types';

const asiento = (numero: number, estado: string, fecha = '2026-05-10') =>
  ({ id: `a${numero}`, numero, estado, fecha }) as unknown as AsientoContable;

const lista = [asiento(1, 'contabilizado'), asiento(2, 'pendiente', '2026-03-31'), asiento(3, 'anulado'), asiento(4, 'pendiente', '2026-04-01')];

describe('comprobantes de los informes', () => {
  it('por defecto solo entra lo contabilizado', () => {
    expect(asientosParaInforme(lista, false).map((a) => a.numero)).toEqual([1]);
  });

  it('el borrador suma los pendientes y nunca los anulados', () => {
    expect(asientosParaInforme(lista, true).map((a) => a.numero)).toEqual([1, 2, 4]);
  });

  it('cuenta los pendientes del periodo, con ambos extremos incluidos', () => {
    expect(pendientesEntre(lista)).toBe(2);
    expect(pendientesEntre(lista, '2026-04-01', '2026-04-30')).toBe(1);
    expect(pendientesEntre(lista, '', '2026-03-31')).toBe(1);
    expect(pendientesEntre([asiento(5, 'pendiente', '2026-03-31T00:00:00.000Z')], '', '2026-03-31')).toBe(1);
  });

  it('en lote sigue con el resto si uno falla y dice cual quedo', async () => {
    const guardados: string[] = [];
    const resultado = await contabilizarEnLote([asiento(2, 'pendiente'), asiento(4, 'pendiente'), asiento(6, 'pendiente')], async (id) => {
      if (id === 'a4') throw new Error('Sin conexion');
      guardados.push(id);
    });
    expect(guardados).toEqual(['a2', 'a6']);
    expect(resultado).toEqual({ hechos: 2, fallidos: [{ numero: 4, motivo: 'Sin conexion' }] });
  });
});
