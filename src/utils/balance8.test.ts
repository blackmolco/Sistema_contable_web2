import { describe, expect, it } from 'vitest';
import { columnasBalance } from './balance8';
import { formatCurrency } from './calculos';

describe('Balance de 8 columnas', () => {
  it('un activo con saldo acreedor (sobregiro) va al Pasivo, sin negativos', () => {
    expect(columnasBalance('activo', 100, 250)).toMatchObject({ saldoAcreedor: 150, inventarioActivo: 0, inventarioPasivo: 150 });
  });

  it('un pasivo o patrimonio con saldo deudor va al Activo', () => {
    expect(columnasBalance('pasivo', 300, 100)).toMatchObject({ inventarioActivo: 200, inventarioPasivo: 0 });
    expect(columnasBalance('patrimonio', 80, 0)).toMatchObject({ inventarioActivo: 80, inventarioPasivo: 0 });
  });

  it('las cuentas de resultado van a Pérdida o Ganancia según su saldo', () => {
    expect(columnasBalance('gasto', 50, 80)).toMatchObject({ resultadoPerdida: 0, resultadoGanancia: 30, inventarioActivo: 0 });
    expect(columnasBalance('ingreso', 40, 10)).toMatchObject({ resultadoPerdida: 30, resultadoGanancia: 0 });
  });

  it('el balance sigue cuadrando: inventario menos pasivo iguala a ganancia menos pérdida', () => {
    const filas = [
      columnasBalance('activo', 100, 400), columnasBalance('pasivo', 50, 0), columnasBalance('patrimonio', 0, 100),
      columnasBalance('gasto', 450, 0), columnasBalance('ingreso', 0, 100),
    ];
    const total = (k: keyof (typeof filas)[number]) => filas.reduce((s, f) => s + f[k], 0);
    expect(total('saldoDeudor')).toBe(total('saldoAcreedor'));
    expect(total('inventarioActivo') - total('inventarioPasivo')).toBe(total('resultadoGanancia') - total('resultadoPerdida'));
    expect(filas.every((f) => Object.values(f).every((v) => v >= 0))).toBe(true);
  });
});

describe('montos negativos', () => {
  it('llevan el signo antes del peso', () => {
    expect(formatCurrency(-1234567)).toBe('-$1.234.567');
    expect(formatCurrency(1500)).toBe('$1.500');
    expect(formatCurrency(-0.2)).toBe('$0');
    expect(formatCurrency(-1500, false)).toBe('-1.500');
  });
});
