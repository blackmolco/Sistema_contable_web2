import { describe, expect, it } from 'vitest';
import { movimientosReales, productosReales } from './datosLocales';
import { cuentasDeEfectivo } from './cuentasEfectivo';
import type { FlujoCaja, ProductoInventario } from '../stores';
import type { Cuenta } from '../types';

describe('datos que quedaron solo en el navegador', () => {
  it('no ofrece subir los movimientos inventados por la antigua conexion bancaria', () => {
    const movimientos = [
      { descripcion: 'Arriendo', categoria: 'Operacional', monto: 100 },
      { descripcion: 'Fintoc: Servicios de Hosting', categoria: 'Sincronizado Fintoc', monto: 45000 },
    ] as unknown as FlujoCaja[];
    expect(movimientosReales(movimientos).map((m) => m.descripcion)).toEqual(['Arriendo']);
  });

  it('no ofrece subir los productos de ejemplo, pero si uno que se cambio', () => {
    const productos = [
      { id: 'prod_001', nombre: 'Notebook Profesional', activo: true },
      { id: 'prod_002', nombre: 'Filtro de aceite', activo: true },
      { id: 'prod_1790000', nombre: 'Bujía', activo: true },
    ] as unknown as ProductoInventario[];
    expect(productosReales(productos).map((p) => p.nombre)).toEqual(['Filtro de aceite', 'Bujía']);
  });
});

describe('cuentasDeEfectivo', () => {
  const cuenta = (codigo: string, nombre: string, extra: Partial<Cuenta> = {}) =>
    ({ codigo, nombre, tipo: 'activo', permiteMovimiento: true, ...extra }) as unknown as Cuenta;

  it('toma caja y bancos de movimiento, ordenadas por codigo', () => {
    const r = cuentasDeEfectivo([
      cuenta('1.1.01.02', 'Banco de Chile'),
      cuenta('1.1.01.01', 'Caja Moneda Nacional'),
      cuenta('1.1.01', 'Caja y Bancos', { permiteMovimiento: false }),
      cuenta('2.1.01.01', 'Préstamo Banco', { tipo: 'pasivo' }),
      cuenta('1.2.01.01', 'Cajones y estanterías'),
    ]);
    expect(r.map((c) => c.codigo)).toEqual(['1.1.01.01', '1.1.01.02']);
  });
});
