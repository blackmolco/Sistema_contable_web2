import { describe, expect, it, vi } from 'vitest';
import { apiFetch } from './httpClient';
import { saveAsiento, updateAsientoEstado } from './apiSync';
import { AsientoContable } from '../types';

vi.mock('./httpClient', () => ({ apiFetch: vi.fn(async () => ({})) }));
vi.mock('./apiAuth', () => ({ getToken: () => 'token-de-prueba' }));

const asiento = (estado: AsientoContable['estado']) => ({
  id: 'a1', numero: 1, fecha: '2026-05-10', glosa: 'Prueba', estado, totalDebe: 100, totalHaber: 100,
  detalles: [{ cuentaId: 'c1', debe: 100, haber: 0 }, { cuentaId: 'c2', debe: 0, haber: 100 }],
}) as unknown as AsientoContable;

const enviado = () => JSON.parse(String(vi.mocked(apiFetch).mock.lastCall?.[1]?.body));

describe('estado del comprobante que llega al servidor', () => {
  it.each(['contabilizado', 'pendiente', 'anulado'] as const)('guardar como %s conserva el estado', async (estado) => {
    await saveAsiento(asiento(estado));
    expect(enviado().estado).toBe(estado);
  });

  it('al contabilizar desde la lista tambien', async () => {
    await updateAsientoEstado('a1', 'contabilizado');
    expect(enviado()).toEqual({ estado: 'contabilizado' });
  });
});
