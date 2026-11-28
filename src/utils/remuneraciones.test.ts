import { describe, expect, it } from 'vitest';
import { datosDelMes, errorEnDatos, jornadaLegal, mismosDatos, nombreMes, pasoActual } from './remuneraciones';

// Cifras inventadas.
const ficha = { sueldoBase: 600000, colacion: 5000, movilizacion: 5000 };
const liq = {
  diasTrabajados: 30, sueldoBase: 600000, bonos: 0, horasExtras: 0, montoHorasExtras: 0,
  gratificacion: 150000, totalImponible: 750000, colacion: 5000, movilizacion: 5000, anticipos: 0, prestamos: 0,
};

describe('datos del mes', () => {
  it('sin liquidacion propone un mes completo con la ficha', () => {
    expect(datosDelMes(ficha, undefined, '2026-11')).toMatchObject({ diasTrabajados: 30, horasSemanales: 42, sueldoBase: 600000, colacion: 5000, bonos: 0 });
  });

  it('muestra lo escrito al calcular', () => {
    const guardada = { ...liq, datosIngreso: { aguinaldo: 40000, horasSemanales: 44, anticipos: 30000 } };
    expect(datosDelMes(ficha, guardada, '2026-09')).toMatchObject({ aguinaldo: 40000, horasSemanales: 44, anticipos: 30000 });
  });

  it('en liquidaciones antiguas recupera el sueldo base de un mes parcial y respeta colacion en cero', () => {
    const otroSueldo = { ...liq, diasTrabajados: 28, sueldoBase: 588000, gratificacion: 147000, totalImponible: 735000, colacion: 0, movilizacion: 0 };
    expect(datosDelMes(ficha, otroSueldo, '2026-05')).toMatchObject({ diasTrabajados: 28, sueldoBase: 630000, colacion: 0, movilizacion: 0, aguinaldo: 0 });
    const conLicencia = { ...liq, diasTrabajados: 25, sueldoBase: 500000, gratificacion: 125000, totalImponible: 625000 };
    expect(datosDelMes(ficha, conLicencia, '2026-07').sueldoBase).toBe(600000);
  });

  it('deduce la jornada usada en las horas extra', () => {
    const junio = { ...liq, bonos: 3000, horasExtras: 3, montoHorasExtras: 14318, gratificacion: 154330, totalImponible: 771648 };
    expect(datosDelMes(ficha, junio, '2026-06')).toMatchObject({ horasExtra: 3, horasSemanales: 44, bonos: 3000, aguinaldo: 0 });
  });

  it('recupera un aguinaldo que no quedo guardado aparte', () => {
    const septiembre = { ...liq, gratificacion: 160000, totalImponible: 800000 };
    expect(datosDelMes(ficha, septiembre, '2026-09').aguinaldo).toBe(40000);
  });

  it('detecta cambios y datos invalidos', () => {
    const d = datosDelMes(ficha, undefined, '2026-11');
    expect(mismosDatos(d, { ...d })).toBe(true);
    expect(mismosDatos(d, { ...d, bonos: 1 })).toBe(false);
    expect(errorEnDatos(d)).toBeNull();
    expect(errorEnDatos({ ...d, sueldoBase: 0 })).toContain('sueldo base');
    expect(errorEnDatos({ ...d, diasTrabajados: 32 })).toContain('días');
  });

  it('nombra el mes y aplica la jornada legal', () => {
    expect(nombreMes('2026-11')).toBe('noviembre 2026');
    expect([jornadaLegal('2026-03'), jornadaLegal('2026-04'), jornadaLegal('2028-04')]).toEqual([44, 42, 40]);
  });
});

describe('paso actual', () => {
  const base = { hayIndicadores: true, activos: 1, calculados: 0, pendientes: 0, centralizadas: 0, viendoComprobante: false, porPagar: null };

  it('avanza de mes a pagado', () => {
    expect(pasoActual({ ...base, hayIndicadores: false })).toBe(0);
    expect(pasoActual(base)).toBe(1);
    expect(pasoActual({ ...base, calculados: 1, pendientes: 1 })).toBe(2);
    expect(pasoActual({ ...base, calculados: 1, pendientes: 1, viendoComprobante: true })).toBe(3);
    expect(pasoActual({ ...base, calculados: 1, centralizadas: 1, porPagar: 500000 })).toBe(4);
    expect(pasoActual({ ...base, calculados: 1, centralizadas: 1, porPagar: 0 })).toBe(5);
  });

  it('no da por pagado lo que aun no puede comprobar', () => {
    expect(pasoActual({ ...base, calculados: 1, centralizadas: 1, porPagar: null })).toBe(4);
  });
});
