import { describe, expect, it } from 'vitest';
import { calendarioTributario, diasHasta, obligacionesQueVencen } from './vencimientos';

const corto = (f: Date) => `${f.getFullYear()}-${f.getMonth() + 1}-${f.getDate()}`;

describe('calendario tributario', () => {
  it('desde el dia 1 muestra lo que vence en el mes en curso, del mes anterior', () => {
    const lista = calendarioTributario(new Date(2026, 11, 1));
    const diciembre = lista.filter((o) => o.fechaVencimiento.getMonth() === 11);
    expect(diciembre.map((o) => [o.categoria, corto(o.fechaVencimiento)])).toEqual([
      ['prevision', '2026-12-13'],
      ['sii', '2026-12-21'], // el 20 es domingo
      ['laboral', '2026-12-31'],
    ]);
    expect(diciembre[0].descripcion).toContain('noviembre');
    expect(diciembre[1].descripcion).toContain('noviembre');
  });

  it('en diciembre ya anuncia la patente de enero', () => {
    const lista = calendarioTributario(new Date(2026, 11, 1));
    expect(lista.find((o) => o.categoria === 'municipal') && corto(lista.find((o) => o.categoria === 'municipal')!.fechaVencimiento)).toBe('2027-1-31');
  });

  it('incluye julio y la renta en abril', () => {
    expect(obligacionesQueVencen(2027, 6).some((o) => o.categoria === 'municipal')).toBe(true);
    expect(obligacionesQueVencen(2027, 5).some((o) => o.categoria === 'municipal')).toBe(false);
    expect(obligacionesQueVencen(2027, 3).find((o) => o.id === 'f22-2027')).toBeDefined();
  });

  it('cuenta dias de calendario sin importar la hora', () => {
    const hoy = new Date(2026, 11, 13, 18, 30);
    expect(diasHasta(new Date(2026, 11, 13), hoy)).toBe(0);
    expect(diasHasta(new Date(2026, 11, 14), hoy)).toBe(1);
    expect(diasHasta(new Date(2026, 11, 12), hoy)).toBe(-1);
  });
});
