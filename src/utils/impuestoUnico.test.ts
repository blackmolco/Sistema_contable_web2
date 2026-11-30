import { describe, expect, it } from 'vitest';
import { impuestoUnico, tablaEnPesos } from './impuestoUnico';

// Tabla mensual de diciembre 2026 publicada por el SII (UTM $72.802).
const UTM = 72_802;
const OFICIAL = [
  { hasta: 982_827, factor: 0, rebaja: 0 },
  { hasta: 2_184_060, factor: 0.04, rebaja: 39_313.08 },
  { hasta: 3_640_100, factor: 0.08, rebaja: 126_675.48 },
  { hasta: 5_096_140, factor: 0.135, rebaja: 326_880.98 },
  { hasta: 6_552_180, factor: 0.23, rebaja: 811_014.28 },
  { hasta: 8_736_240, factor: 0.304, rebaja: 1_295_875.6 },
  { hasta: 22_568_620, factor: 0.35, rebaja: 1_697_742.64 },
  { hasta: Infinity, factor: 0.4, rebaja: 2_826_173.64 },
];

describe('impuesto único de segunda categoría', () => {
  it('coincide con la tabla oficial en pesos', () => {
    tablaEnPesos(UTM).forEach((fila, i) => {
      expect(fila.factor).toBe(OFICIAL[i].factor);
      expect(fila.rebaja).toBeCloseTo(OFICIAL[i].rebaja, 1);
      if (OFICIAL[i].hasta !== Infinity) expect(fila.hasta).toBeCloseTo(OFICIAL[i].hasta, 0);
    });
  });

  it('un sueldo de 1.500.000 paga 20.687', () => {
    expect(impuestoUnico(1_500_000, UTM).impuesto).toBe(20_687);
  });

  it('entre 150 y 310 UTM sigue en 35%', () => {
    const base = 200 * UTM;
    expect(impuestoUnico(base, UTM)).toMatchObject({ factor: 0.35, impuesto: Math.round(base * 0.35 - 23.32 * UTM) });
  });

  it('sobre 310 UTM aplica 40% y no hay saltos entre tramos', () => {
    expect(impuestoUnico(400 * UTM, UTM).factor).toBe(0.4);
    for (const limite of [13.5, 30, 50, 70, 90, 120, 310]) {
      const antes = impuestoUnico(limite * UTM, UTM).impuesto;
      const despues = impuestoUnico(limite * UTM + 10, UTM).impuesto;
      expect(Math.abs(despues - antes)).toBeLessThan(400);
    }
  });

  it('nunca es negativo', () => {
    expect(impuestoUnico(0, UTM).impuesto).toBe(0);
    expect(impuestoUnico(-5000, UTM).impuesto).toBe(0);
  });
});
