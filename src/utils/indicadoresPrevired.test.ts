import { describe, it, expect } from 'vitest';
import { aFormulario, conservarCorregidos, desdeFormulario, diferencias, esBoletinSinCorreccion, type BoletinLeido, type Indicadores } from './indicadoresPrevired';

const base: Indicadores = {
  periodo: '2026-05', valorUf: 40610.69, valorUtm: 70588, sueldoMinimo: 553553, topeAfpSaludUf: 90, topeCesantiaUf: 135.2,
  tasaSis: 0.0162, valorTramoA: 22601, valorTramoB: 13870, valorTramoC: 4382,
};

describe('formulario de indicadores', () => {
  it('muestra el SIS en porcentaje y lo guarda como fraccion', () => {
    const valores = aFormulario({ ...base, detalle: { afp: { habitat: { trabajador: 11.27 } } } });
    expect(valores.tasaSis).toBe('1.62');
    expect(valores['detalle.afp.habitat.trabajador']).toBe('11.27');
    const { indice } = desdeFormulario('2026-05', valores);
    expect(indice?.tasaSis).toBe(0.0162);
    expect(indice?.detalle?.afp.habitat.trabajador).toBe(11.27);
    expect(indice?.detalle?.rentasMinimas.dependientes).toBe(553553);
  });

  it('avisa los datos imprescindibles que faltan y no envia vacios', () => {
    const valores = aFormulario(base);
    delete valores.valorUf;
    expect(desdeFormulario('2026-05', valores).faltan).toContain('UF último día del mes');
    expect(desdeFormulario('', aFormulario(base)).faltan).toContain('Mes');
    const { indice } = desdeFormulario('2026-05', aFormulario(base));
    expect(indice?.detalle?.apv).toBeUndefined();
  });
});

describe('boletin anterior a una correccion retroactiva', () => {
  const leido: BoletinLeido = {
    ...base, sueldoMinimo: 539000, valorTramoA: 22007, valorTramoB: 13505, valorTramoC: 4267,
    detalle: { rentasMinimas: { dependientes: 539000 }, asignacionFamiliar: { rentaMaxA: 631976 }, afp: { uno: { trabajador: 10.46 } } },
    avisos: [], actual: base,
  };

  it('se detecta y se pueden conservar los valores corregidos', () => {
    expect(esBoletinSinCorreccion(leido)).toBe(true);
    const r = conservarCorregidos(leido);
    expect(r.sueldoMinimo).toBe(553553);
    expect(r.valorTramoA).toBe(22601);
    expect(r.detalle?.rentasMinimas).toEqual({ dependientes: 553553 });
    expect(r.detalle?.asignacionFamiliar).toBeUndefined();
    expect(r.detalle?.afp.uno.trabajador).toBe(10.46); // el resto del boletin si se toma
    expect(r).not.toHaveProperty('actual');
  });

  it('un mes nuevo no se considera sin correccion', () => {
    expect(esBoletinSinCorreccion({ ...leido, actual: null })).toBe(false);
  });

  it('lista lo que cambia en los datos principales', () => {
    const cambios = diferencias(leido, base);
    expect(cambios.map(c => c.etiqueta)).toContain('Sueldo mínimo (dependientes)');
    expect(diferencias(base, base)).toEqual([]);
    expect(diferencias(base, null)).toEqual([]);
  });
});
