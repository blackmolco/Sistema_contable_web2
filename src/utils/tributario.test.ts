import { describe, expect, it } from 'vitest';
import { ppmProPyme, porcentaje, tasaPrimeraCategoria } from './tributario';

describe('tasa de Primera Categoría', () => {
  it.each([[2023, 0.1], [2024, 0.125], [2025, 0.125], [2027, 0.125], [2028, 0.15]])('Pro Pyme %i', (anio, tasa) => {
    expect(tasaPrimeraCategoria('propyme', anio)).toBe(tasa);
  });

  it('general 27% hasta 2026; sin dato confirmado no supone una tasa', () => {
    expect(tasaPrimeraCategoria('general', 2026)).toBe(0.27);
    expect(tasaPrimeraCategoria('general', 2027)).toBeNull();
    expect(tasaPrimeraCategoria('propyme', 2029)).toBeNull();
  });

  it('la transparente no paga Primera Categoría', () => {
    expect(tasaPrimeraCategoria('transparente', 2026)).toBe(0);
  });

  it('muestra decimales de la tasa', () => {
    expect(porcentaje(0.125)).toBe('12,5%');
    expect(porcentaje(0.27)).toBe('27%');
  });
});

describe('PPM Pro Pyme', () => {
  it('rebajado desde agosto 2025 hasta diciembre 2027', () => {
    expect(ppmProPyme('2025-08')).toEqual({ menor: 0.125, mayor: 0.25 });
    expect(ppmProPyme('2027-12')).toEqual({ menor: 0.125, mayor: 0.25 });
  });

  it('normal entre enero y julio 2025, y sin dato después de 2027', () => {
    expect(ppmProPyme('2025-07')).toEqual({ menor: 0.25, mayor: 0.5 });
    expect(ppmProPyme('2028-01')).toBeNull();
  });
});
