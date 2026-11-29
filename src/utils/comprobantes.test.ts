import { describe, expect, it } from 'vitest';
import { comprobanteVigente } from './comprobantes';
import { AsientoContable } from '../types';

const asientos = [
  { id: 'vigente', numero: 4, estado: 'contabilizado' },
  { id: 'borrador', numero: 5, estado: 'pendiente' },
  { id: 'anulado', numero: 6, estado: 'anulado' },
] as unknown as AsientoContable[];

describe('comprobanteVigente', () => {
  it('sin comprobante o con uno anulado se puede borrar', () => {
    expect(comprobanteVigente(undefined, asientos)).toBeNull();
    expect(comprobanteVigente('anulado', asientos)).toBeNull();
  });

  it('un contabilizado o un borrador siguen respaldando el documento', () => {
    expect(comprobanteVigente('vigente', asientos)).toEqual({ id: 'vigente', numero: 4 });
    expect(comprobanteVigente('borrador', asientos)).toEqual({ id: 'borrador', numero: 5 });
  });

  it('si no está cargado en pantalla se considera vigente', () => {
    expect(comprobanteVigente('desconocido', asientos)).toEqual({ id: 'desconocido' });
  });
});
