import { describe, expect, it } from 'vitest';
import { documentosDelPeriodo } from './centralizacion';
import { DocumentoTributario } from '../types';

const doc = (numero: number, tipo: string, libro: 'ventas' | 'compras', extra: Record<string, unknown> = {}) =>
  ({ numero, tipo, libro, fecha: '2026-05-01', estado: 'emitido', ...extra }) as unknown as DocumentoTributario;

const documentos = [
  doc(1, 'factura', 'ventas'), doc(2, 'factura', 'ventas', { asientoId: 'a' }), doc(3, 'factura', 'ventas', { estado: 'anulado' }),
  doc(4, 'boleta', 'ventas'), doc(5, 'factura_compra', 'compras'), doc(6, 'nota_credito', 'compras'), doc(7, 'guia_despacho', 'ventas'),
  doc(8, 'factura', 'ventas', { fecha: '2026-06-01' }), doc(9, 'factura', 'ventas', { estado: 'pendiente' }),
];
const numeros = (libro: 'ventas' | 'compras' | 'boletas') => documentosDelPeriodo(documentos, libro, 2026, 5).porContabilizar.map((d) => d.numero);

describe('documentos por centralizar', () => {
  it('separa ventas, boletas y compras sin repetir', () => {
    expect(numeros('ventas')).toEqual([1, 9]);
    expect(numeros('boletas')).toEqual([4]);
    expect(numeros('compras')).toEqual([5, 6]);
  });

  it('no vuelve a contabilizar lo que ya tiene comprobante', () => {
    expect(documentosDelPeriodo(documentos, 'ventas', 2026, 5).yaContabilizados).toBe(1);
  });
});
