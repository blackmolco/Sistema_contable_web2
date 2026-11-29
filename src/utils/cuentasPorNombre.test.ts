import { describe, expect, it } from 'vitest';
import {
  buscarCuentaPorNombre, CUENTA_CORRECCION_ABONO, CUENTA_CORRECCION_CARGO, CUENTA_GASTO_DEPRECIACION, CUENTA_MERCADERIAS,
  CUENTAS_ACTIVO, CUENTAS_DEPRECIACION_ACUMULADA,
} from './cuentasPorNombre';
import { Cuenta } from '../types';

const cuenta = (codigo: string, nombre: string, tipo = 'activo', permiteMovimiento = true) =>
  ({ id: codigo, codigo, nombre, tipo, permiteMovimiento }) as unknown as Cuenta;

const conPuntos = [
  cuenta('1.1.04.01', 'Mercaderías Afectas'), cuenta('1.2.02.02', 'Equipos de Computación'), cuenta('1.2.03', 'Depreciación Acumulada', 'activo', false),
  cuenta('1.2.03.02', 'Dep. Acumulada Equipos de Computación'), cuenta('4.1.02.04', 'Corrección Monetaria Saldo Acreedor', 'ingreso'),
  cuenta('7.1.01.03', 'Depreciación', 'gasto'), cuenta('7.1.01.06', 'Corrección Monetaria', 'gasto'),
];
const estandar = [
  cuenta('1-03-006-0001', 'Equipos Computacionales'), cuenta('1-03-006-0002', 'Depreciacion Acumulada'),
  cuenta('1-02-003-0001', 'Existencias Mercaderías'), cuenta('5-02-006-0001', 'Depreciación del Ejercicio', 'gasto'),
];
const codigo = (c: Cuenta[], criterio: Parameters<typeof buscarCuentaPorNombre>[1]) => buscarCuentaPorNombre(c, criterio)?.cuentaCodigo;

describe('cuentas por nombre', () => {
  it('las encuentra en un plan propio', () => {
    expect(codigo(conPuntos, CUENTAS_ACTIVO.computacional)).toBe('1.2.02.02');
    expect(codigo(conPuntos, CUENTAS_DEPRECIACION_ACUMULADA.computacional)).toBe('1.2.03.02');
    expect(codigo(conPuntos, CUENTA_GASTO_DEPRECIACION)).toBe('7.1.01.03');
    expect(codigo(conPuntos, CUENTA_CORRECCION_ABONO)).toBe('4.1.02.04');
    expect(codigo(conPuntos, CUENTA_CORRECCION_CARGO)).toBe('7.1.01.06');
    expect(codigo(conPuntos, CUENTA_MERCADERIAS)).toBe('1.1.04.01');
  });

  it('y en el plan estandar, usando el codigo si el nombre es generico', () => {
    expect(codigo(estandar, CUENTAS_ACTIVO.computacional)).toBe('1-03-006-0001');
    expect(codigo(estandar, CUENTAS_DEPRECIACION_ACUMULADA.computacional)).toBe('1-03-006-0002');
    expect(codigo(estandar, CUENTA_GASTO_DEPRECIACION)).toBe('5-02-006-0001');
    expect(codigo(estandar, CUENTA_MERCADERIAS)).toBe('1-02-003-0001');
  });

  it('si no existe no inventa una', () => {
    expect(buscarCuentaPorNombre(conPuntos, CUENTAS_ACTIVO.maquinaria)).toBeNull();
    expect(buscarCuentaPorNombre(estandar, CUENTA_CORRECCION_ABONO)).toBeNull();
  });
});
