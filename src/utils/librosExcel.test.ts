import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { construirLibro, serieDeFecha } from './excel';
import { hojaDiario, hojaDocumentos, hojaEstado, hojaMayor } from './librosExcel';
import { mayorDeCuenta } from './mayor';
import { AsientoContable, Cuenta } from '../types';

const linea = (codigo: string, debe: number, haber: number) => ({ cuentaCodigo: codigo, cuentaNombre: `Cuenta ${codigo}`, debe, haber });
const asiento = (numero: number, fecha: string, d: string, h: string, monto: number) =>
  ({ id: `a${numero}`, numero, fecha, glosa: `Glosa ${numero}`, detalles: [linea(d, monto, 0), linea(h, 0, monto)] }) as unknown as AsientoContable;

const cuentas = [{ codigo: '1.1', tipo: 'activo' }, { codigo: '4.1', tipo: 'ingreso' }] as unknown as Cuenta[];
const asientos = [
  asiento(2, '2026-02-01', '1.1', '4.1', 300),
  asiento(1, '2025-12-31', '1.1', '4.1', 1000),
  asiento(3, '2026-03-05', '1.1', '4.1', 50),
];

const filasDe = (hoja: Parameters<typeof construirLibro>[0][number]) => {
  const libro = construirLibro([hoja]);
  return XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[libro.SheetNames[0]], { header: 1 });
};

describe('fechas en Excel', () => {
  it('no corren de día', () => {
    expect(serieDeFecha('2026-01-01')).toBe(46023);
    expect(serieDeFecha('2026-01-01T00:00:00.000Z')).toBe(46023);
    expect(serieDeFecha('')).toBeNull();
  });
});

describe('mayor de una cuenta', () => {
  it('arrastra el saldo anterior y ordena por fecha', () => {
    const r = mayorDeCuenta(asientos, cuentas, '1.1', '2026-01-01', '2026-02-28');
    expect(r.saldoAnterior).toBe(1000);
    expect(r.movimientos.map((m) => [m.numeroAsiento, m.saldo])).toEqual([[2, 1300]]);
  });

  it('las cuentas de resultado parten de cero', () => {
    expect(mayorDeCuenta(asientos, cuentas, '4.1', '2026-01-01', '').saldoAnterior).toBe(0);
  });
});

describe('libros en Excel', () => {
  it('Diario: una fila por línea y totales cuadrados, con montos numéricos', () => {
    const hoja = hojaDiario(asientos, ['Empresa', 'LIBRO DIARIO']);
    expect(hoja.filas).toHaveLength(7);
    expect(hoja.filas.at(-1)?.slice(-2)).toEqual([1350, 1350]);
    const libro = construirLibro([hoja]);
    const primeraFecha = libro.Sheets['Libro Diario'].A5;
    expect(primeraFecha).toMatchObject({ t: 'n', z: 'dd-mm-yyyy' });
    expect(libro.Sheets['Libro Diario'].H5).toMatchObject({ t: 'n', v: 300, z: '#,##0' });
    // El número de comprobante no lleva separador de miles.
    expect(libro.Sheets['Libro Diario'].B5.z).toBeUndefined();
  });

  it('Mayor completo: todas las cuentas y total de movimientos', () => {
    const filas = filasDe(hojaMayor(asientos, cuentas, '2026-01-01', '2026-12-31', ['Empresa']));
    const textos = filas.flat().filter((c) => typeof c === 'string');
    expect(textos).toContain('Cuenta 1.1');
    expect(textos).toContain('Cuenta 4.1');
    expect(filas.at(-1)).toEqual(expect.arrayContaining(['TOTAL DE MOVIMIENTOS', 350, 350]));
  });

  it('Mayor de una sola cuenta', () => {
    const hoja = hojaMayor(asientos, cuentas, '', '', ['Empresa'], '1.1');
    expect(hoja.filas.filter((f) => f[0]).every((f) => f[0] === '1.1')).toBe(true);
    expect(hoja.filas.find((f) => f[4] === 'Total de la cuenta')?.slice(5)).toEqual([1350, 0, 1350]);
  });

  it('Compras y ventas suman con las notas de crédito en negativo', () => {
    const doc = (total: number) => ({ fecha: '2026-05-01', tipoDocumento: 'Factura', numeroDocumento: 1, rut: '', razonSocial: 'X', exento: 0, neto: total, iva: 0, total });
    expect(hojaDocumentos('Libro de Ventas', [doc(100), doc(-30)], []).filas.at(-1)?.slice(-4)).toEqual([0, 70, 0, 70]);
  });

  it('Estado financiero: total por grupo y totales finales', () => {
    const hoja = hojaEstado('Balance General', [{ titulo: 'Activo', cuentas: [{ codigo: '1.1', nombre: 'Caja', saldo: 10 }] }], [['TOTAL ACTIVOS', 10]], []);
    expect(hoja.filas).toContainEqual([null, 'Total Activo', 10]);
    expect(hoja.filas.at(-1)).toEqual([null, 'TOTAL ACTIVOS', 10]);
  });
});
