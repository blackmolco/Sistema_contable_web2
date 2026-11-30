/** Contenido de cada libro en Excel. */
import { AsientoContable, Cuenta } from '../types';
import type { Celda, HojaExcel } from './excel';
import { cuentasConMovimientos, mayorDeCuenta } from './mayor';

const suma = <T,>(lista: T[], valor: (x: T) => number) => lista.reduce((s, x) => s + (valor(x) || 0), 0);

export function hojaDiario(asientos: AsientoContable[], encabezado: string[]): HojaExcel {
  const filas: Celda[][] = asientos.flatMap((a) => a.detalles.map((d): Celda[] => [
    { fecha: a.fecha }, a.numero, a.glosa, d.cuentaCodigo, d.cuentaNombre,
    d.rutAuxiliar ?? '', d.nombreAuxiliar ?? '', d.debe, d.haber,
  ]));
  const lineas = asientos.flatMap((a) => a.detalles);
  filas.push([null, null, 'TOTALES', null, null, null, null, suma(lineas, (d) => d.debe), suma(lineas, (d) => d.haber)]);
  return {
    nombre: 'Libro Diario',
    encabezado,
    columnas: [
      { titulo: 'Fecha', ancho: 12 }, { titulo: 'N° comprobante', ancho: 15 }, { titulo: 'Glosa', ancho: 48 },
      { titulo: 'Código', ancho: 14 }, { titulo: 'Cuenta', ancho: 38 }, { titulo: 'RUT', ancho: 14 },
      { titulo: 'Auxiliar', ancho: 30 }, { titulo: 'Debe', ancho: 16, monto: true }, { titulo: 'Haber', ancho: 16, monto: true },
    ],
    filas,
  };
}

/** Mayor de las cuentas indicadas (o de todas), una a continuación de otra. */
export function hojaMayor(
  asientos: AsientoContable[], cuentas: Cuenta[], desde: string, hasta: string, encabezado: string[], soloCodigo?: string,
): HojaExcel {
  const filas: Celda[][] = [];
  let totalDebe = 0;
  let totalHaber = 0;
  cuentasConMovimientos(asientos)
    .filter((c) => !soloCodigo || c.codigo === soloCodigo)
    .forEach(({ codigo, nombre }) => {
      const { saldoAnterior, movimientos } = mayorDeCuenta(asientos, cuentas, codigo, desde, hasta);
      // Sin movimientos ni saldo en el rango no aporta nada al libro.
      if (!movimientos.length && !saldoAnterior) return;
      if (desde) filas.push([codigo, nombre, null, null, `Saldo anterior al ${desde}`, null, null, saldoAnterior]);
      movimientos.forEach((m) => filas.push([codigo, nombre, { fecha: m.fecha }, m.numeroAsiento, m.glosa, m.debe, m.haber, m.saldo]));
      const debe = suma(movimientos, (m) => m.debe);
      const haber = suma(movimientos, (m) => m.haber);
      totalDebe += debe;
      totalHaber += haber;
      filas.push([codigo, nombre, null, null, 'Total de la cuenta', debe, haber, movimientos.at(-1)?.saldo ?? saldoAnterior], []);
    });
  if (!soloCodigo) filas.push([null, null, null, null, 'TOTAL DE MOVIMIENTOS', totalDebe, totalHaber, null]);
  return {
    nombre: 'Libro Mayor',
    encabezado: [...encabezado, 'Saldo positivo: deudor. Saldo negativo: acreedor.'],
    columnas: [
      { titulo: 'Código', ancho: 14 }, { titulo: 'Cuenta', ancho: 38 }, { titulo: 'Fecha', ancho: 12 },
      { titulo: 'N° comprobante', ancho: 15 }, { titulo: 'Glosa', ancho: 48 }, { titulo: 'Debe', ancho: 16, monto: true },
      { titulo: 'Haber', ancho: 16, monto: true }, { titulo: 'Saldo', ancho: 16, monto: true },
    ],
    filas,
  };
}

export interface RegistroLibroExcel {
  fecha: string; tipoDocumento: string; numeroDocumento: number; rut: string; razonSocial: string;
  exento: number; neto: number; iva: number; total: number;
}

export function hojaDocumentos(nombre: string, registros: RegistroLibroExcel[], encabezado: string[]): HojaExcel {
  const filas: Celda[][] = registros.map((r) => [
    { fecha: r.fecha }, r.tipoDocumento, r.numeroDocumento, r.rut, r.razonSocial, r.exento, r.neto, r.iva, r.total,
  ]);
  filas.push([null, null, null, null, 'TOTALES',
    suma(registros, (r) => r.exento), suma(registros, (r) => r.neto), suma(registros, (r) => r.iva), suma(registros, (r) => r.total)]);
  return {
    nombre,
    encabezado,
    columnas: [
      { titulo: 'Fecha', ancho: 12 }, { titulo: 'Tipo de documento', ancho: 22 }, { titulo: 'N°', ancho: 10 },
      { titulo: 'RUT', ancho: 14 }, { titulo: 'Razón social', ancho: 42 }, { titulo: 'Exento', ancho: 15, monto: true },
      { titulo: 'Neto', ancho: 15, monto: true }, { titulo: 'IVA', ancho: 15, monto: true }, { titulo: 'Total', ancho: 15, monto: true },
    ],
    filas,
  };
}

export interface GrupoEstado {
  titulo: string;
  cuentas: { codigo: string; nombre: string; saldo: number }[];
}

/** Un estado financiero: cada grupo con sus cuentas y su total, y los totales finales. */
export function hojaEstado(nombre: string, grupos: GrupoEstado[], totales: [string, number][], encabezado: string[]): HojaExcel {
  const filas: Celda[][] = [];
  grupos.forEach((g) => {
    filas.push([null, g.titulo.toUpperCase(), null]);
    g.cuentas.forEach((c) => filas.push([c.codigo, c.nombre, c.saldo]));
    filas.push([null, `Total ${g.titulo}`, suma(g.cuentas, (c) => c.saldo)], []);
  });
  totales.forEach(([titulo, valor]) => filas.push([null, titulo, valor]));
  return {
    nombre,
    encabezado,
    columnas: [{ titulo: 'Código', ancho: 14 }, { titulo: 'Concepto', ancho: 52 }, { titulo: 'Monto', ancho: 18, monto: true }],
    filas,
  };
}
