import { describe, expect, it } from 'vitest';
import { pendientesEmpresa, proximosVencimientos } from './panelInicio';
import { AsientoContable, Cuenta } from '../types';

describe('vencimientos', () => {
  it('lista los proximos plazos desde la fecha, con el mes que se declara', () => {
    const v = proximosVencimientos(new Date(2026, 10, 28));
    expect(v.map((x) => [x.fecha, x.nombre, x.dias])).toEqual([
      ['13 dic 2026', 'Cotizaciones Previred de noviembre', 15],
      ['21 dic 2026', 'F29 de noviembre', 23], // el 20 es domingo
      ['13 ene 2027', 'Cotizaciones Previred de diciembre', 46],
      ['20 ene 2027', 'F29 de diciembre', 53],
    ]);
  });

  it('incluye el plazo de hoy y descarta los pasados', () => {
    const v = proximosVencimientos(new Date(2026, 10, 13), 2);
    expect(v[0]).toMatchObject({ dias: 0, nombre: 'Cotizaciones Previred de octubre' });
    expect(v[1].fecha).toBe('20 nov 2026');
  });
});

describe('pendientes', () => {
  const cuentas = [{ id: 'porPagar', tipoAuxiliar: 'trabajador', naturaleza: 'acreedora' }] as unknown as Cuenta[];
  const asiento = (estado: string, debe: number, haber: number, fecha = '2026-05-10') => ({ estado, fecha, detalles: [{ cuentaId: 'porPagar', debe, haber }] }) as unknown as AsientoContable;
  const base = { cuentas, periodo: '2026-11', indicadoresCargados: true, liquidacionesSinContabilizar: 0 };

  it('no inventa pendientes', () => {
    expect(pendientesEmpresa({ ...base, asientos: [] })).toEqual([]);
    expect(pendientesEmpresa({ ...base, asientos: [], indicadoresCargados: null, liquidacionesSinContabilizar: null })).toEqual([]);
  });

  it('el aviso de pendientes dice de que meses son y lleva a verlos todos', () => {
    const [aviso] = pendientesEmpresa({ ...base, asientos: [asiento('pendiente', 0, 0, '2026-10-02'), asiento('pendiente', 0, 0, '2026-03-16')] });
    expect(aviso.detalle).toContain('De marzo 2026 a octubre 2026');
    expect(aviso.destino).toBe('/asientos?estado=pendiente');
  });

  it('detecta lo que falta y no cuenta lo anulado', () => {
    const lista = pendientesEmpresa({
      ...base, indicadoresCargados: false, liquidacionesSinContabilizar: 2,
      asientos: [asiento('contabilizado', 0, 500000), asiento('anulado', 0, 900000), asiento('pendiente', 200000, 0)],
    });
    expect(lista.map((p) => p.id)).toEqual(['comprobantes', 'indicadores', 'liquidaciones', 'sueldos']);
    expect(lista[3].titulo).toContain('300.000');
  });
});
