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

describe('lo que responde el servidor', () => {
  it('usa el numero que asigno el servidor, no el de la pantalla', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ id: 'a1', numero: 57 });
    await expect(saveAsiento(asiento('contabilizado'))).resolves.toEqual({ id: 'a1', numero: 57 });
  });

  it('si el servidor rechaza, el error llega a la pantalla', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error('El período 05/2026 está cerrado'));
    await expect(saveAsiento(asiento('contabilizado'))).rejects.toThrow('cerrado');
  });

  it('un comprobante sin lineas no se da por guardado', async () => {
    await expect(saveAsiento({ ...asiento('pendiente'), detalles: [] })).rejects.toThrow('líneas');
  });
});
